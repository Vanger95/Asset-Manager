from __future__ import annotations
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from database import get_supabase
from auth import get_current_user

router = APIRouter()


class CreateSessionBody(BaseModel):
    title: str
    documentIds: list[int] = []


def _fmt_session(s: dict) -> dict:
    return {
        "id": s["id"],
        "title": s["title"],
        "documentIds": s.get("document_ids") or [],
        "messageCount": s.get("message_count", 0),
        "createdAt": s["created_at"],
        "updatedAt": s.get("updated_at", s["created_at"]),
    }


def _fmt_message(m: dict) -> dict:
    return {
        "id": m["id"],
        "sessionId": m["session_id"],
        "role": m["role"],
        "content": m["content"],
        "sources": m.get("sources") or [],
        "confidenceScore": m.get("confidence_score"),
        "createdAt": m["created_at"],
    }


@router.get("/sessions")
async def list_sessions(user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("sessions").select("*").eq("user_id", user_id).order("updated_at", desc=True).execute()
    return [_fmt_session(s) for s in (resp.data or [])]


@router.post("/sessions", status_code=201)
async def create_session(body: CreateSessionBody, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]

    # Validate that all requested document IDs belong to this user
    if body.documentIds:
        owned = db.table("documents").select("id").eq("user_id", user_id).in_("id", body.documentIds).execute()
        owned_ids = {d["id"] for d in (owned.data or [])}
        invalid = [did for did in body.documentIds if did not in owned_ids]
        if invalid:
            raise HTTPException(403, f"Documents not found or not owned by user: {invalid}")

    resp = db.table("sessions").insert({
        "user_id": user_id,
        "title": body.title,
        "document_ids": body.documentIds,
        "message_count": 0,
    }).execute()
    return _fmt_session(resp.data[0])


@router.get("/sessions/{session_id}")
async def get_session(session_id: int, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("sessions").select("*").eq("id", session_id).eq("user_id", user_id).maybe_single().execute()
    if not resp.data:
        raise HTTPException(404, "Session not found")
    session = _fmt_session(resp.data)

    msgs_resp = db.table("messages").select("*").eq("session_id", session_id).order("created_at").execute()
    session["messages"] = [_fmt_message(m) for m in (msgs_resp.data or [])]
    return session


@router.delete("/sessions/{session_id}", status_code=204)
async def delete_session(session_id: int, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("sessions").select("id").eq("id", session_id).eq("user_id", user_id).maybe_single().execute()
    if not resp.data:
        raise HTTPException(404, "Session not found")
    db.table("messages").delete().eq("session_id", session_id).execute()
    db.table("sessions").delete().eq("id", session_id).execute()


@router.get("/sessions/{session_id}/messages")
async def list_messages(session_id: int, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("sessions").select("id").eq("id", session_id).eq("user_id", user_id).maybe_single().execute()
    if not resp.data:
        raise HTTPException(404, "Session not found")
    msgs = db.table("messages").select("*").eq("session_id", session_id).order("created_at").execute()
    return [_fmt_message(m) for m in (msgs.data or [])]
