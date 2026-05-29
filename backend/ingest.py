import io
import csv
import uuid
import datetime
import traceback
from pathlib import Path
from typing import Optional

import chromadb
from openai import OpenAI

from config import (
    UPLOAD_DIR,
    CHROMA_DIR,
    CHROMA_COLLECTION_NAME,
    OPENAI_API_KEY,
    EMBEDDING_MODEL,
    CHUNK_SIZE,
    CHUNK_OVERLAP,
    MIN_CHUNK_LENGTH,
)
from models import DocumentStatus


# ---------------------------------------------------------------------------
# Clients (module-level singletons)
# ---------------------------------------------------------------------------

_openai_client: Optional[OpenAI] = None
_chroma_client: Optional[chromadb.PersistentClient] = None
_collection = None


def get_openai_client() -> OpenAI:
    global _openai_client
    if _openai_client is None:
        _openai_client = OpenAI(api_key=OPENAI_API_KEY)
    return _openai_client


def get_chroma_client() -> chromadb.PersistentClient:
    global _chroma_client
    if _chroma_client is None:
        _chroma_client = chromadb.PersistentClient(path=str(CHROMA_DIR))
    return _chroma_client


def get_collection():
    global _collection
    if _collection is None:
        client = get_chroma_client()
        _collection = client.get_or_create_collection(
            name=CHROMA_COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
        )
    return _collection


# ---------------------------------------------------------------------------
# Text extraction
# ---------------------------------------------------------------------------

def extract_text_from_pdf(path: Path) -> list[tuple[str, int]]:
    """Returns list of (text, page_number) tuples."""
    from pypdf import PdfReader

    reader = PdfReader(str(path))
    pages = []
    for i, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        if text.strip():
            pages.append((text.strip(), i))
    return pages


def extract_text_from_docx(path: Path) -> str:
    from docx import Document

    doc = Document(str(path))
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
    return "\n\n".join(paragraphs)


def extract_text_from_csv(path: Path) -> str:
    rows = []
    with open(path, newline="", encoding="utf-8", errors="replace") as f:
        reader = csv.reader(f)
        for row in reader:
            rows.append(", ".join(row))
    return "\n".join(rows)


def extract_text_from_xlsx(path: Path) -> str:
    import openpyxl

    wb = openpyxl.load_workbook(str(path), read_only=True, data_only=True)
    sheets: list[str] = []
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        rows = []
        for row in ws.iter_rows(values_only=True):
            cells = [str(c) if c is not None else "" for c in row]
            if any(c.strip() for c in cells):
                rows.append(", ".join(cells))
        if rows:
            sheets.append(f"Sheet: {sheet_name}\n" + "\n".join(rows))
    wb.close()
    return "\n\n".join(sheets)


def extract_text_from_txt(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


def extract_text(path: Path, file_type: str) -> list[tuple[str, Optional[int]]]:
    """
    Returns a list of (text_segment, page_number_or_None).
    For PDF we get per-page segments; for other formats one big segment.
    """
    ext = file_type.lower().lstrip(".")

    if ext == "pdf":
        pages = extract_text_from_pdf(path)
        return [(text, page) for text, page in pages]

    if ext == "docx":
        text = extract_text_from_docx(path)
    elif ext == "csv":
        text = extract_text_from_csv(path)
    elif ext == "xlsx":
        text = extract_text_from_xlsx(path)
    elif ext == "txt":
        text = extract_text_from_txt(path)
    else:
        raise ValueError(f"Unsupported file type: {ext}")

    return [(text, None)]


# ---------------------------------------------------------------------------
# Chunking
# ---------------------------------------------------------------------------

def chunk_text(
    text: str,
    page_number: Optional[int] = None,
) -> list[tuple[str, Optional[int]]]:
    """Split text into overlapping chunks; carry page_number through."""
    chunks: list[tuple[str, Optional[int]]] = []
    start = 0
    length = len(text)

    while start < length:
        end = min(start + CHUNK_SIZE, length)
        chunk = text[start:end].strip()
        if len(chunk) >= MIN_CHUNK_LENGTH:
            chunks.append((chunk, page_number))
        start += CHUNK_SIZE - CHUNK_OVERLAP
        if start >= length:
            break

    return chunks


def build_chunks(
    segments: list[tuple[str, Optional[int]]],
) -> list[tuple[str, Optional[int]]]:
    """Chunk all segments and return flat list of (chunk_text, page_number)."""
    all_chunks: list[tuple[str, Optional[int]]] = []
    for text, page in segments:
        all_chunks.extend(chunk_text(text, page))
    return all_chunks


# ---------------------------------------------------------------------------
# Embeddings
# ---------------------------------------------------------------------------

def embed_texts(texts: list[str]) -> list[list[float]]:
    client = get_openai_client()
    # ChromaDB batch limit is 5461; stay well under it
    BATCH = 500
    embeddings: list[list[float]] = []
    for i in range(0, len(texts), BATCH):
        batch = texts[i : i + BATCH]
        response = client.embeddings.create(model=EMBEDDING_MODEL, input=batch)
        embeddings.extend([d.embedding for d in response.data])
    return embeddings


# ---------------------------------------------------------------------------
# Metadata store (simple JSON file per document)
# ---------------------------------------------------------------------------

import json

_META_FILE = UPLOAD_DIR / "_meta.json"


def _load_meta() -> dict:
    if _META_FILE.exists():
        try:
            return json.loads(_META_FILE.read_text())
        except Exception:
            return {}
    return {}


def _save_meta(meta: dict) -> None:
    _META_FILE.write_text(json.dumps(meta, indent=2))


def save_document_meta(doc_id: str, data: dict) -> None:
    meta = _load_meta()
    meta[doc_id] = data
    _save_meta(meta)


def get_document_meta(doc_id: str) -> Optional[dict]:
    return _load_meta().get(doc_id)


def list_documents_meta() -> list[dict]:
    return list(_load_meta().values())


def delete_document_meta(doc_id: str) -> bool:
    meta = _load_meta()
    if doc_id in meta:
        del meta[doc_id]
        _save_meta(meta)
        return True
    return False


# ---------------------------------------------------------------------------
# Main ingest function
# ---------------------------------------------------------------------------

def ingest_document(
    file_bytes: bytes,
    filename: str,
    file_type: str,
    doc_id: Optional[str] = None,
) -> dict:
    """
    Persist file, extract text, chunk, embed, upsert into ChromaDB.
    Returns document metadata dict.
    """
    doc_id = doc_id or str(uuid.uuid4())
    now = datetime.datetime.utcnow().isoformat() + "Z"

    # Write file to disk
    safe_name = Path(filename).name
    file_path = UPLOAD_DIR / f"{doc_id}_{safe_name}"
    file_path.write_bytes(file_bytes)

    meta: dict = {
        "id": doc_id,
        "name": filename,
        "file_type": file_type,
        "file_size": len(file_bytes),
        "status": DocumentStatus.processing,
        "chunk_count": 0,
        "error_message": None,
        "file_path": str(file_path),
        "created_at": now,
        "updated_at": now,
    }
    save_document_meta(doc_id, meta)

    try:
        # Extract
        segments = extract_text(file_path, file_type)
        if not segments:
            raise ValueError("No text could be extracted from this file.")

        # Chunk
        chunks = build_chunks(segments)
        if not chunks:
            raise ValueError("Document produced no usable text chunks.")

        # Embed
        texts = [c[0] for c in chunks]
        embeddings = embed_texts(texts)

        # Upsert into ChromaDB
        collection = get_collection()

        ids: list[str] = []
        metadatas: list[dict] = []
        documents: list[str] = []

        for i, ((chunk_text_val, page_num), embedding) in enumerate(
            zip(chunks, embeddings)
        ):
            chunk_id = f"{doc_id}__chunk__{i}"
            ids.append(chunk_id)
            documents.append(chunk_text_val)
            metadatas.append(
                {
                    "document_id": doc_id,
                    "document_name": filename,
                    "chunk_index": i,
                    "page_number": page_num if page_num is not None else -1,
                }
            )

        # ChromaDB upsert in batches
        CHROMA_BATCH = 500
        for b in range(0, len(ids), CHROMA_BATCH):
            collection.upsert(
                ids=ids[b : b + CHROMA_BATCH],
                embeddings=embeddings[b : b + CHROMA_BATCH],
                documents=documents[b : b + CHROMA_BATCH],
                metadatas=metadatas[b : b + CHROMA_BATCH],
            )

        meta["status"] = DocumentStatus.indexed
        meta["chunk_count"] = len(chunks)
        meta["updated_at"] = datetime.datetime.utcnow().isoformat() + "Z"

    except Exception as exc:
        meta["status"] = DocumentStatus.failed
        meta["error_message"] = str(exc)
        meta["updated_at"] = datetime.datetime.utcnow().isoformat() + "Z"

    save_document_meta(doc_id, meta)
    return meta


def delete_document(doc_id: str) -> bool:
    """Remove document chunks from ChromaDB and its metadata."""
    try:
        collection = get_collection()
        # Query all chunk IDs for this document
        results = collection.get(where={"document_id": doc_id})
        if results and results.get("ids"):
            collection.delete(ids=results["ids"])
    except Exception:
        pass

    # Remove file from disk
    meta = get_document_meta(doc_id)
    if meta and meta.get("file_path"):
        fp = Path(meta["file_path"])
        if fp.exists():
            try:
                fp.unlink()
            except Exception:
                pass

    return delete_document_meta(doc_id)


def reindex_document(doc_id: str) -> dict:
    """Re-process an existing document from its stored file."""
    meta = get_document_meta(doc_id)
    if not meta:
        raise ValueError(f"Document {doc_id} not found.")

    file_path = Path(meta["file_path"])
    if not file_path.exists():
        raise FileNotFoundError(f"Source file for document {doc_id} is missing.")

    # Delete old chunks from ChromaDB
    try:
        collection = get_collection()
        results = collection.get(where={"document_id": doc_id})
        if results and results.get("ids"):
            collection.delete(ids=results["ids"])
    except Exception:
        pass

    file_bytes = file_path.read_bytes()
    return ingest_document(
        file_bytes=file_bytes,
        filename=meta["name"],
        file_type=meta["file_type"],
        doc_id=doc_id,
    )
