from __future__ import annotations
from fastapi import APIRouter, Depends
from database import get_supabase
from auth import get_current_user
from chroma import count_user_chunks

router = APIRouter()


@router.get("/analytics")
async def get_analytics(user: dict = Depends(get_current_user)):
    """Combined analytics endpoint — stats + recent activity + query history."""
    db = get_supabase()
    user_id = user["sub"]

    docs_resp = db.table("documents").select("id,status,size_bytes").eq("user_id", user_id).execute()
    docs = docs_resp.data or []

    total_documents = len(docs)
    indexed_documents = sum(1 for d in docs if d["status"] == "indexed")
    processing_documents = sum(1 for d in docs if d["status"] == "processing")
    storage_used_bytes = sum(d.get("size_bytes", 0) or 0 for d in docs)
    total_chunks = count_user_chunks(user_id)

    sessions_resp = db.table("sessions").select("id,title").eq("user_id", user_id).execute()
    session_map = {s["id"]: s["title"] for s in (sessions_resp.data or [])}
    session_ids = list(session_map.keys())

    activity_resp = db.table("activity").select("*").eq("user_id", user_id).order("created_at", desc=True).limit(20).execute()

    query_history = []
    total_queries = 0
    if session_ids:
        msgs_resp = (
            db.table("messages")
            .select("*")
            .in_("session_id", session_ids)
            .eq("role", "user")
            .order("created_at", desc=True)
            .limit(50)
            .execute()
        )
        asst_resp = (
            db.table("messages")
            .select("session_id,confidence_score,sources")
            .in_("session_id", session_ids)
            .eq("role", "assistant")
            .order("created_at", desc=True)
            .limit(100)
            .execute()
        )
        asst_by_session: dict[int, dict] = {}
        for m in reversed(asst_resp.data or []):
            asst_by_session[m["session_id"]] = m

        total_queries = len(msgs_resp.data or [])
        query_history = [
            {
                "id": q["id"],
                "question": q["content"],
                "sessionTitle": session_map.get(q["session_id"], "Unknown session"),
                "sourceCount": len(asst_by_session.get(q["session_id"], {}).get("sources") or []),
                "confidenceScore": (asst_by_session.get(q["session_id"]) or {}).get("confidence_score"),
                "createdAt": q["created_at"],
            }
            for q in (msgs_resp.data or [])
        ]

    return {
        "stats": {
            "totalDocuments": total_documents,
            "indexedDocuments": indexed_documents,
            "processingDocuments": processing_documents,
            "storageUsedBytes": storage_used_bytes,
            "totalChunks": total_chunks,
            "totalQueries": total_queries,
        },
        "recentActivity": [
            {
                "id": a["id"],
                "type": a["type"],
                "description": a["description"],
                "documentName": a.get("document_name"),
                "createdAt": a["created_at"],
            }
            for a in (activity_resp.data or [])
        ],
        "queryHistory": query_history,
    }


@router.get("/analytics/stats")
async def get_stats(user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]

    docs_resp = db.table("documents").select("id,status,size_bytes").eq("user_id", user_id).execute()
    docs = docs_resp.data or []

    total_documents = len(docs)
    indexed_documents = sum(1 for d in docs if d["status"] == "indexed")
    processing_documents = sum(1 for d in docs if d["status"] == "processing")
    storage_used_bytes = sum(d.get("size_bytes", 0) or 0 for d in docs)

    total_chunks = count_user_chunks(user_id)

    msgs_resp = db.table("messages").select("session_id").eq("role", "user").execute()
    sessions_resp = db.table("sessions").select("id").eq("user_id", user_id).execute()
    session_ids = {s["id"] for s in (sessions_resp.data or [])}
    total_queries = sum(1 for m in (msgs_resp.data or []) if m["session_id"] in session_ids)

    return {
        "totalDocuments": total_documents,
        "indexedDocuments": indexed_documents,
        "processingDocuments": processing_documents,
        "storageUsedBytes": storage_used_bytes,
        "totalChunks": total_chunks,
        "totalQueries": total_queries,
    }


@router.get("/analytics/recent-activity")
async def recent_activity(user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("activity").select("*").eq("user_id", user_id).order("created_at", desc=True).limit(20).execute()
    return [
        {
            "id": a["id"],
            "type": a["type"],
            "description": a["description"],
            "documentName": a.get("document_name"),
            "createdAt": a["created_at"],
        }
        for a in (resp.data or [])
    ]


@router.get("/analytics/query-history")
async def query_history(user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]

    sessions_resp = db.table("sessions").select("id,title").eq("user_id", user_id).execute()
    session_map = {s["id"]: s["title"] for s in (sessions_resp.data or [])}
    session_ids = list(session_map.keys())

    if not session_ids:
        return []

    msgs_resp = (
        db.table("messages")
        .select("*")
        .in_("session_id", session_ids)
        .eq("role", "user")
        .order("created_at", desc=True)
        .limit(50)
        .execute()
    )

    asst_resp = (
        db.table("messages")
        .select("session_id,confidence_score,sources")
        .in_("session_id", session_ids)
        .eq("role", "assistant")
        .order("created_at", desc=True)
        .limit(100)
        .execute()
    )

    asst_by_session: dict[int, dict] = {}
    for m in reversed(asst_resp.data or []):
        asst_by_session[m["session_id"]] = m

    return [
        {
            "id": q["id"],
            "question": q["content"],
            "sessionTitle": session_map.get(q["session_id"], "Unknown session"),
            "sourceCount": len(asst_by_session.get(q["session_id"], {}).get("sources") or []),
            "confidenceScore": (asst_by_session.get(q["session_id"]) or {}).get("confidence_score"),
            "createdAt": q["created_at"],
        }
        for q in (msgs_resp.data or [])
    ]
