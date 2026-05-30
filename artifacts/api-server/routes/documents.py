import os
import shutil
import asyncio
import logging
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, BackgroundTasks
from database import get_supabase
from auth import get_current_user, get_optional_user
from chroma import delete_document_chunks
from lib.rag import index_document
from lib.plans import get_limits
from config import get_settings

router = APIRouter()
logger = logging.getLogger(__name__)

ALLOWED_TYPES = {"pdf", "csv", "txt", "docx", "xlsx"}


def _upload_dir() -> str:
    d = os.path.join(os.path.dirname(os.path.dirname(__file__)), get_settings().upload_dir)
    os.makedirs(d, exist_ok=True)
    return d


def _fmt_doc(d: dict) -> dict:
    return {
        "id": d["id"],
        "name": d["filename"],
        "fileType": d["file_type"],
        "fileSize": d["size_bytes"],
        "status": d["status"],
        "chunkCount": d.get("chunk_count", 0),
        "errorMessage": d.get("error_message"),
        "createdAt": d["created_at"],
        "updatedAt": d.get("updated_at", d["created_at"]),
    }


async def _run_indexing(user_id: str, doc_id: int, file_path: str, file_type: str):
    try:
        await index_document(user_id, doc_id, file_path, file_type)
    except Exception as e:
        logger.error(f"Indexing failed for doc {doc_id}: {e}")


@router.get("/documents")
async def list_documents(user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("documents").select("*").eq("user_id", user_id).order("created_at").execute()
    return [_fmt_doc(d) for d in (resp.data or [])]


@router.post("/documents", status_code=201)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    db = get_supabase()
    user_id = user["sub"]

    ext = (file.filename or "").rsplit(".", 1)[-1].lower()
    if ext not in ALLOWED_TYPES:
        raise HTTPException(400, f"Unsupported file type: {ext}. Allowed: {', '.join(ALLOWED_TYPES)}")

    # Plan limit check
    user_row = db.table("users").select("plan").eq("id", user_id).maybe_single().execute()
    plan = (user_row.data or {}).get("plan", "free")
    limits = get_limits(plan)

    existing = db.table("documents").select("id", count="exact").eq("user_id", user_id).execute()
    doc_count = existing.count or 0
    if doc_count >= limits["max_documents"]:
        raise HTTPException(403, f"Document limit reached ({limits['max_documents']} docs on {plan} plan). Please upgrade.")

    # Save file
    upload_dir = _upload_dir()
    import time, random, string
    unique = f"{int(time.time())}_{''.join(random.choices(string.ascii_lowercase, k=6))}"
    safe_name = f"{unique}_{file.filename}"
    file_path = os.path.join(upload_dir, safe_name)

    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    size_bytes = os.path.getsize(file_path)

    # Upsert user row
    db.table("users").upsert({"id": user_id, "plan": plan}, on_conflict="id").execute()

    # Insert document record
    insert_resp = db.table("documents").insert({
        "user_id": user_id,
        "filename": file.filename,
        "file_path": file_path,
        "file_type": ext,
        "size_bytes": size_bytes,
        "status": "processing",
        "chunk_count": 0,
    }).execute()

    doc = insert_resp.data[0]

    # Log activity
    db.table("activity").insert({
        "user_id": user_id,
        "type": "upload",
        "description": f'Uploaded "{file.filename}"',
    }).execute()

    # Background indexing
    background_tasks.add_task(_run_indexing, user_id, doc["id"], file_path, ext)

    return _fmt_doc(doc)


@router.get("/documents/{doc_id}")
async def get_document(doc_id: int, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("documents").select("*").eq("id", doc_id).eq("user_id", user_id).maybe_single().execute()
    if not resp.data:
        raise HTTPException(404, "Document not found")
    return _fmt_doc(resp.data)


@router.delete("/documents/{doc_id}", status_code=204)
async def delete_document(doc_id: int, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("documents").select("*").eq("id", doc_id).eq("user_id", user_id).maybe_single().execute()
    if not resp.data:
        raise HTTPException(404, "Document not found")

    doc = resp.data

    # Delete ChromaDB chunks
    delete_document_chunks(user_id, doc_id)

    # Delete file
    try:
        if doc.get("file_path") and os.path.exists(doc["file_path"]):
            os.unlink(doc["file_path"])
    except Exception:
        pass

    db.table("documents").delete().eq("id", doc_id).execute()

    db.table("activity").insert({
        "user_id": user_id,
        "type": "delete",
        "description": f'Deleted "{doc["filename"]}"',
    }).execute()


@router.post("/documents/{doc_id}/reindex")
async def reindex_document(
    doc_id: int,
    background_tasks: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("documents").select("*").eq("id", doc_id).eq("user_id", user_id).maybe_single().execute()
    if not resp.data:
        raise HTTPException(404, "Document not found")

    doc = resp.data
    db.table("documents").update({"status": "processing", "chunk_count": 0, "error_message": None}).eq("id", doc_id).execute()

    delete_document_chunks(user_id, doc_id)
    background_tasks.add_task(_run_indexing, user_id, doc_id, doc["file_path"], doc["file_type"])

    doc["status"] = "processing"
    doc["chunk_count"] = 0
    return _fmt_doc(doc)
