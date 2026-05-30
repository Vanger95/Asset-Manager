from __future__ import annotations
import json
import logging
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from database import get_supabase
from auth import get_current_user
from lib.rag import retrieve_relevant_chunks, stream_answer, compute_confidence
from lib.plans import get_limits

router = APIRouter()
logger = logging.getLogger(__name__)


class AskBody(BaseModel):
    question: str


async def _sse_generator(session_id: int, user_id: str, question: str):
    db = get_supabase()

    # Get session
    sess_resp = db.table("sessions").select("*").eq("id", session_id).eq("user_id", user_id).maybe_single().execute()
    if not sess_resp.data:
        yield f"data: {json.dumps({'error': 'Session not found'})}\n\n"
        return

    session = sess_resp.data
    doc_ids: list[int] = session.get("document_ids") or []

    # Check query limit
    user_resp = db.table("users").select("plan, query_count, query_reset_at").eq("id", user_id).maybe_single().execute()
    if user_resp.data:
        user_row = user_resp.data
        plan = user_row.get("plan", "free")
        limits = get_limits(plan)
        query_count = user_row.get("query_count", 0) or 0
        if query_count >= limits["max_queries_per_month"]:
            max_q = limits["max_queries_per_month"]
            err = f"Query limit reached ({max_q}/month on {plan} plan). Please upgrade."
            yield f"data: {json.dumps({'error': err})}\n\n"
            return

    # Save user message
    db.table("messages").insert({
        "session_id": session_id,
        "role": "user",
        "content": question,
        "sources": [],
    }).execute()

    # Get history
    hist_resp = db.table("messages").select("role,content").eq("session_id", session_id).order("created_at").execute()
    history = hist_resp.data or []

    # Get doc names — filter by user_id to prevent cross-tenant filename disclosure
    doc_names: dict[int, str] = {}
    if doc_ids:
        docs_resp = db.table("documents").select("id,filename").eq("user_id", user_id).in_("id", doc_ids).execute()
        doc_names = {d["id"]: d["filename"] for d in (docs_resp.data or [])}

    # Retrieve chunks
    chunks = await retrieve_relevant_chunks(user_id, doc_ids, question)
    confidence = compute_confidence(chunks)

    # Stream answer
    full_content = ""
    try:
        async for token in stream_answer(question, chunks, history[:-1], doc_names):
            full_content += token
            yield f"data: {json.dumps({'content': token})}\n\n"

        sources = [
            {
                "documentId": c.get("doc_id"),
                "documentName": doc_names.get(c.get("doc_id"), "Unknown"),
                "chunkText": c["text"][:300],
                "relevanceScore": c.get("relevance_score", 0),
            }
            for c in chunks
        ]

        # Save assistant message
        db.table("messages").insert({
            "session_id": session_id,
            "role": "assistant",
            "content": full_content,
            "sources": sources,
            "confidence_score": confidence,
        }).execute()

        # Update session message count + query count
        new_count = len(history) + 2
        db.table("sessions").update({"message_count": new_count}).eq("id", session_id).execute()
        db.table("users").update({"query_count": (user_resp.data or {}).get("query_count", 0) + 1 if user_resp.data else 1}).eq("id", user_id).execute()

        db.table("activity").insert({
            "user_id": user_id,
            "type": "query",
            "description": f'Query in "{session.get("title", "")}": "{question[:80]}{"..." if len(question) > 80 else ""}"',
        }).execute()

        yield f"data: {json.dumps({'done': True, 'sources': sources, 'confidence': confidence})}\n\n"

    except Exception as e:
        logger.error(f"Stream error: {e}")
        yield f"data: {json.dumps({'error': 'Failed to generate response'})}\n\n"


@router.post("/chat/sessions/{session_id}/ask")
async def ask(
    session_id: int,
    body: AskBody,
    user: dict = Depends(get_current_user),
):
    user_id = user["sub"]
    return StreamingResponse(
        _sse_generator(session_id, user_id, body.question),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )
