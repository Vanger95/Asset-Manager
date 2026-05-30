from __future__ import annotations
import logging
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from database import get_supabase
from auth import get_current_user

router = APIRouter()
logger = logging.getLogger(__name__)


class CreateJobBody(BaseModel):
    title: str
    description: str | None = None
    location: str | None = None
    salary_range: str | None = None
    status: str = "active"


def _fmt_job(job: dict, candidates: list[dict] | None = None) -> dict:
    analyzed = [c for c in (candidates or []) if c.get("match_score") is not None]
    avg_score = (
        round(sum(c["match_score"] for c in analyzed) / len(analyzed))
        if analyzed else None
    )
    result = {
        "id": job["id"],
        "title": job["title"],
        "description": job.get("description"),
        "status": job.get("status", "active"),
        "location": job.get("location"),
        "salaryRange": job.get("salary_range"),
        "candidateCount": len(candidates) if candidates is not None else job.get("candidate_count", 0),
        "avgScore": avg_score,
        "createdAt": job["created_at"],
        "updatedAt": job.get("updated_at", job["created_at"]),
    }
    if candidates is not None:
        result["candidates"] = [
            {
                "id": c["id"],
                "jobId": c["job_id"],
                "jobTitle": job["title"],
                "name": c["name"],
                "email": c.get("email"),
                "status": c["status"],
                "matchScore": c.get("match_score"),
                "recommendation": c.get("recommendation"),
                "topSkills": (c.get("matched_skills") or [])[:5],
                "createdAt": c["created_at"],
            }
            for c in candidates
        ]
    return result


@router.get("/rr/jobs")
async def list_jobs(user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    jobs_resp = db.table("rr_jobs").select("*").eq("user_id", user_id).order("created_at", desc=True).execute()
    jobs = jobs_resp.data or []

    result = []
    for job in jobs:
        cands_resp = db.table("rr_candidates").select("match_score").eq("job_id", job["id"]).execute()
        cands = cands_resp.data or []
        analyzed = [c for c in cands if c.get("match_score") is not None]
        avg = round(sum(c["match_score"] for c in analyzed) / len(analyzed)) if analyzed else None
        result.append({
            "id": job["id"],
            "title": job["title"],
            "description": job.get("description"),
            "status": job.get("status", "active"),
            "location": job.get("location"),
            "salaryRange": job.get("salary_range"),
            "candidateCount": len(cands),
            "avgScore": avg,
            "createdAt": job["created_at"],
            "updatedAt": job.get("updated_at", job["created_at"]),
        })

    return result


@router.post("/rr/jobs", status_code=201)
async def create_job(body: CreateJobBody, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]

    if not body.title.strip():
        raise HTTPException(400, "Title is required")

    # Only create rr_users row if it doesn't exist — preserve webhook-managed plan
    existing = db.table("rr_users").select("id").eq("id", user_id).maybe_single().execute()
    if not existing.data:
        db.table("rr_users").insert({"id": user_id, "plan": "free"}).execute()

    resp = db.table("rr_jobs").insert({
        "user_id": user_id,
        "title": body.title.strip(),
        "description": body.description,
        "location": body.location,
        "salary_range": body.salary_range,
        "status": body.status,
    }).execute()

    job = resp.data[0]
    return {
        "id": job["id"],
        "title": job["title"],
        "description": job.get("description"),
        "status": job.get("status", "active"),
        "location": job.get("location"),
        "salaryRange": job.get("salary_range"),
        "candidateCount": 0,
        "avgScore": None,
        "createdAt": job["created_at"],
        "updatedAt": job.get("updated_at", job["created_at"]),
    }


@router.get("/rr/jobs/{job_id}")
async def get_job(job_id: int, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]

    job_resp = db.table("rr_jobs").select("*").eq("id", job_id).eq("user_id", user_id).maybe_single().execute()
    if not job_resp.data:
        raise HTTPException(404, "Job not found")

    cands_resp = db.table("rr_candidates").select("*").eq("job_id", job_id).order("match_score", desc=True, nullsfirst=False).execute()
    return _fmt_job(job_resp.data, cands_resp.data or [])


@router.delete("/rr/jobs/{job_id}", status_code=204)
async def delete_job(job_id: int, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("rr_jobs").select("id").eq("id", job_id).eq("user_id", user_id).maybe_single().execute()
    if not resp.data:
        raise HTTPException(404, "Job not found")
    db.table("rr_candidates").delete().eq("job_id", job_id).execute()
    db.table("rr_jobs").delete().eq("id", job_id).execute()
