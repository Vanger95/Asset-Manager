from __future__ import annotations
from fastapi import APIRouter, Depends
from database import get_supabase
from auth import get_current_user
from chroma import count_user_chunks
from lib.plans import get_limits

router = APIRouter()


@router.get("/users/me")
async def get_me(user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    user_email = user.get("email", "")

    # Only set defaults for brand-new rows — never overwrite plan/billing fields
    existing = db.table("users").select("id").eq("id", user_id).maybe_single().execute()
    if not existing.data:
        db.table("users").insert({
            "id": user_id,
            "email": user_email,
            "plan": "free",
        }).execute()

    row_resp = db.table("users").select("*").eq("id", user_id).maybe_single().execute()
    row = row_resp.data or {}

    plan = row.get("plan", "free")
    limits_data = get_limits(plan)

    docs_resp = db.table("documents").select("id,size_bytes").eq("user_id", user_id).execute()
    docs = docs_resp.data or []

    sess_resp = db.table("sessions").select("id").eq("user_id", user_id).execute()
    session_ids = [s["id"] for s in (sess_resp.data or [])]

    total_queries = 0
    if session_ids:
        msgs_resp = db.table("messages").select("id", count="exact").in_("session_id", session_ids).eq("role", "user").execute()
        total_queries = msgs_resp.count or 0

    return {
        "id": user_id,
        "email": user_email,
        "name": user_email.split("@")[0] if user_email else "User",
        "plan": plan,
        "planStatus": row.get("plan_status", "active"),
        "planExpiresAt": None,
        "queriesThisMonth": row.get("query_count", 0) or 0,
        "createdAt": row.get("created_at", ""),
        "usage": {
            "documents": len(docs),
            "storageBytes": sum(d.get("size_bytes", 0) or 0 for d in docs),
        },
        "limits": {
            "maxDocuments": limits_data["max_documents"],
            "maxStorageBytes": limits_data["max_storage_bytes"],
            "maxQueriesPerMonth": limits_data["max_queries_per_month"],
            "maxTeamMembers": 1 if plan == "free" else (5 if plan == "pro" else 20),
            "encryptionAtRest": plan != "free",
            "auditLogs": plan in ("pro", "team"),
            "teamWorkspaces": plan == "team",
        },
    }
