from __future__ import annotations
from fastapi import APIRouter, Depends, Query
from database import get_supabase
from auth import get_current_user

router = APIRouter()


@router.get("/audit-logs")
async def get_audit_logs(
    user: dict = Depends(get_current_user),
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    action: str | None = Query(None),
    resource_type: str | None = Query(None),
):
    db = get_supabase()
    user_id = user["sub"]

    offset = (page - 1) * limit

    query = (
        db.table("activity")
        .select("*", count="exact")
        .eq("user_id", user_id)
        .order("created_at", desc=True)
        .range(offset, offset + limit - 1)
    )

    if action:
        query = query.eq("type", action)

    resp = query.execute()
    total = resp.count or 0
    items = resp.data or []

    return {
        "logs": [
            {
                "id": a["id"],
                "action": a.get("type", "unknown"),
                "resourceType": a.get("resource_type"),
                "resourceName": a.get("document_name") or a.get("description", "")[:60],
                "ipAddress": None,
                "createdAt": a["created_at"],
            }
            for a in items
        ],
        "total": total,
        "page": page,
        "pageSize": limit,
    }
