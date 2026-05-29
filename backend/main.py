import io
import uuid
import datetime
import asyncio
from pathlib import Path
from typing import Optional, AsyncIterator

from fastapi import FastAPI, File, UploadFile, HTTPException, BackgroundTasks, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import uvicorn

from config import (
    API_PREFIX,
    CORS_ORIGINS,
    ALLOWED_EXTENSIONS,
    MAX_UPLOAD_BYTES,
    OPENAI_API_KEY,
)
from models import (
    DocumentMeta,
    DocumentStatus,
    IngestResponse,
    DeleteResponse,
    ChatRequest,
    ChatResponse,
    HealthResponse,
    Source,
)
from ingest import (
    ingest_document,
    delete_document,
    reindex_document,
    get_document_meta,
    list_documents_meta,
    get_collection,
    save_document_meta,
)
from rag import retrieve, compute_confidence, stream_answer, answer


# ---------------------------------------------------------------------------
# App setup
# ---------------------------------------------------------------------------

app = FastAPI(
    title="DocAssist API",
    description="RAG-powered document assistant backend",
    version="1.0.0",
    docs_url=f"{API_PREFIX}/docs",
    redoc_url=f"{API_PREFIX}/redoc",
    openapi_url=f"{API_PREFIX}/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _meta_to_doc(meta: dict) -> DocumentMeta:
    return DocumentMeta(
        id=meta["id"],
        name=meta["name"],
        file_type=meta["file_type"],
        file_size=meta["file_size"],
        status=DocumentStatus(meta["status"]),
        chunk_count=meta.get("chunk_count", 0),
        error_message=meta.get("error_message"),
        created_at=meta["created_at"],
        updated_at=meta["updated_at"],
    )


def _validate_extension(filename: str) -> str:
    ext = Path(filename).suffix.lstrip(".").lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=415,
            detail=(
                f"Unsupported file type '.{ext}'. "
                f"Allowed types: {', '.join(sorted(ALLOWED_EXTENSIONS))}."
            ),
        )
    return ext


def _validate_size(data: bytes) -> None:
    if len(data) > MAX_UPLOAD_BYTES:
        mb = MAX_UPLOAD_BYTES // (1024 * 1024)
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {mb} MB.",
        )


# ---------------------------------------------------------------------------
# Background ingestion task
# ---------------------------------------------------------------------------

def _background_ingest(
    file_bytes: bytes, filename: str, file_type: str, doc_id: str
) -> None:
    ingest_document(
        file_bytes=file_bytes,
        filename=filename,
        file_type=file_type,
        doc_id=doc_id,
    )


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@app.get(
    f"{API_PREFIX}/health",
    response_model=HealthResponse,
    summary="Health check",
    tags=["system"],
)
def health_check() -> HealthResponse:
    chroma_ok = False
    doc_count = 0
    try:
        col = get_collection()
        doc_count = col.count()
        chroma_ok = True
    except Exception:
        pass

    return HealthResponse(
        status="ok",
        chroma_connected=chroma_ok,
        openai_configured=bool(OPENAI_API_KEY),
        document_count=len(list_documents_meta()),
    )


# ---------------------------------------------------------------------------
# Documents — list
# ---------------------------------------------------------------------------

@app.get(
    f"{API_PREFIX}/documents",
    response_model=list[DocumentMeta],
    summary="List all documents",
    tags=["documents"],
)
def list_documents() -> list[DocumentMeta]:
    metas = list_documents_meta()
    return [_meta_to_doc(m) for m in metas]


# ---------------------------------------------------------------------------
# Documents — upload
# ---------------------------------------------------------------------------

@app.post(
    f"{API_PREFIX}/documents",
    response_model=IngestResponse,
    status_code=201,
    summary="Upload and ingest a document",
    tags=["documents"],
)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
) -> IngestResponse:
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided.")

    ext = _validate_extension(file.filename)
    file_bytes = await file.read()
    _validate_size(file_bytes)

    doc_id = str(uuid.uuid4())
    now = datetime.datetime.utcnow().isoformat() + "Z"

    # Persist stub metadata immediately so callers can poll status
    stub: dict = {
        "id": doc_id,
        "name": file.filename,
        "file_type": ext,
        "file_size": len(file_bytes),
        "status": DocumentStatus.pending,
        "chunk_count": 0,
        "error_message": None,
        "file_path": "",
        "created_at": now,
        "updated_at": now,
    }
    save_document_meta(doc_id, stub)

    # Run ingestion in the background so the HTTP response returns fast
    background_tasks.add_task(
        _background_ingest, file_bytes, file.filename, ext, doc_id
    )

    return IngestResponse(
        document_id=doc_id,
        name=file.filename,
        file_type=ext,
        file_size=len(file_bytes),
        status=DocumentStatus.pending,
        chunk_count=0,
        message="Document accepted. Processing in background — poll /status for updates.",
    )


# ---------------------------------------------------------------------------
# Documents — get one
# ---------------------------------------------------------------------------

@app.get(
    f"{API_PREFIX}/documents/{{doc_id}}",
    response_model=DocumentMeta,
    summary="Get document metadata",
    tags=["documents"],
)
def get_document(doc_id: str) -> DocumentMeta:
    meta = get_document_meta(doc_id)
    if not meta:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
    return _meta_to_doc(meta)


# ---------------------------------------------------------------------------
# Documents — delete
# ---------------------------------------------------------------------------

@app.delete(
    f"{API_PREFIX}/documents/{{doc_id}}",
    response_model=DeleteResponse,
    summary="Delete a document and its chunks",
    tags=["documents"],
)
def remove_document(doc_id: str) -> DeleteResponse:
    meta = get_document_meta(doc_id)
    if not meta:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")
    ok = delete_document(doc_id)
    return DeleteResponse(
        document_id=doc_id,
        deleted=ok,
        message="Document deleted." if ok else "Deletion failed.",
    )


# ---------------------------------------------------------------------------
# Documents — re-index
# ---------------------------------------------------------------------------

@app.post(
    f"{API_PREFIX}/documents/{{doc_id}}/reindex",
    response_model=IngestResponse,
    summary="Re-index an existing document",
    tags=["documents"],
)
def reindex(doc_id: str, background_tasks: BackgroundTasks) -> IngestResponse:
    meta = get_document_meta(doc_id)
    if not meta:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found.")

    now = datetime.datetime.utcnow().isoformat() + "Z"
    meta["status"] = DocumentStatus.pending
    meta["chunk_count"] = 0
    meta["error_message"] = None
    meta["updated_at"] = now
    save_document_meta(doc_id, meta)

    def _bg_reindex(did: str) -> None:
        reindex_document(did)

    background_tasks.add_task(_bg_reindex, doc_id)

    return IngestResponse(
        document_id=doc_id,
        name=meta["name"],
        file_type=meta["file_type"],
        file_size=meta["file_size"],
        status=DocumentStatus.pending,
        chunk_count=0,
        message="Re-indexing started.",
    )


# ---------------------------------------------------------------------------
# Chat — non-streaming
# ---------------------------------------------------------------------------

@app.post(
    f"{API_PREFIX}/chat",
    response_model=ChatResponse,
    summary="Ask a question (full response)",
    tags=["chat"],
)
def chat(request: ChatRequest) -> ChatResponse:
    if not OPENAI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="OPENAI_API_KEY is not configured on the server.",
        )

    sources = retrieve(
        question=request.question,
        document_ids=request.document_ids if request.document_ids else None,
        top_k=request.top_k,
    )
    response_text = answer(question=request.question, sources=sources)
    confidence = compute_confidence(sources)

    return ChatResponse(
        answer=response_text,
        sources=sources,
        confidence=confidence,
        session_id=request.session_id,
    )


# ---------------------------------------------------------------------------
# Chat — streaming (SSE)
# ---------------------------------------------------------------------------

@app.post(
    f"{API_PREFIX}/chat/stream",
    summary="Ask a question (streaming SSE)",
    tags=["chat"],
    response_class=StreamingResponse,
)
def chat_stream(request: ChatRequest) -> StreamingResponse:
    """
    Returns a Server-Sent Events stream.

    Each token arrives as:
        data: {"content": "..."}\n\n

    When generation is complete, a final event carries sources + confidence:
        data: {"done": true, "sources": [...], "confidence": 0.87}\n\n
    """
    if not OPENAI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="OPENAI_API_KEY is not configured on the server.",
        )

    import json

    def _generate() -> Iterator[str]:
        sources = retrieve(
            question=request.question,
            document_ids=request.document_ids if request.document_ids else None,
            top_k=request.top_k,
        )

        for token in stream_answer(question=request.question, sources=sources):
            yield f"data: {json.dumps({'content': token})}\n\n"

        confidence = compute_confidence(sources)
        sources_payload = [s.model_dump() for s in sources]
        yield (
            f"data: {json.dumps({'done': True, 'sources': sources_payload, 'confidence': confidence})}\n\n"
        )

    from typing import Iterator

    return StreamingResponse(
        _generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import os

    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
