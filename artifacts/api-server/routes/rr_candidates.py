from __future__ import annotations
import os
import shutil
import logging
import asyncio
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks, Query
from database import get_supabase
from auth import get_current_user
from lib.file_parser import parse_file
from lib.rr_analysis import analyze_cv
from lib.plans import get_rr_limits
from config import get_settings

router = APIRouter()
logger = logging.getLogger(__name__)

ALLOWED_TYPES = {"pdf", "docx", "txt"}


def _rr_upload_dir() -> str:
    d = os.path.join(os.path.dirname(os.path.dirname(__file__)), get_settings().upload_dir, "rr")
    os.makedirs(d, exist_ok=True)
    return d


def _fmt_candidate(c: dict, job_title: str | None = None) -> dict:
    return {
        "id": c["id"],
        "jobId": c["job_id"],
        "jobTitle": job_title or c.get("job_title"),
        "name": c["name"],
        "email": c.get("email"),
        "status": c["status"],
        "matchScore": c.get("match_score"),
        "recommendation": c.get("recommendation"),
        "summary": c.get("summary"),
        "strengths": c.get("strengths") or [],
        "weaknesses": c.get("weaknesses") or [],
        "matchedSkills": c.get("matched_skills") or [],
        "missingSkills": c.get("missing_skills") or [],
        "interviewQuestions": c.get("interview_questions") or [],
        "topSkills": (c.get("matched_skills") or [])[:5],
        "createdAt": c["created_at"],
    }


async def _run_analysis(candidate_id: int):
    db = get_supabase()
    try:
        cand_resp = db.table("rr_candidates").select("*").eq("id", candidate_id).maybe_single().execute()
        if not cand_resp.data:
            return
        cand = cand_resp.data

        job_resp = db.table("rr_jobs").select("title,description").eq("id", cand["job_id"]).maybe_single().execute()
        job = job_resp.data or {}

        db.table("rr_candidates").update({"status": "analyzing"}).eq("id", candidate_id).execute()

        analysis = await analyze_cv(
            cand.get("cv_text", "") or "",
            job.get("title", "Unknown Role"),
            job.get("description"),
        )

        db.table("rr_candidates").update({
            "status": "analyzed",
            "match_score": analysis["match_score"],
            "summary": analysis["summary"],
            "strengths": analysis["strengths"],
            "weaknesses": analysis["weaknesses"],
            "matched_skills": analysis["matched_skills"],
            "missing_skills": analysis["missing_skills"],
            "interview_questions": analysis["interview_questions"],
            "recommendation": analysis["recommendation"],
        }).eq("id", candidate_id).execute()

    except Exception as e:
        logger.error(f"CV analysis failed for candidate {candidate_id}: {e}")
        db.table("rr_candidates").update({"status": "failed"}).eq("id", candidate_id).execute()


@router.get("/rr/candidates")
async def list_candidates(
    job_id: int | None = Query(None),
    min_score: int | None = Query(None),
    user: dict = Depends(get_current_user),
):
    db = get_supabase()
    user_id = user["sub"]

    query = db.table("rr_candidates").select("*, rr_jobs(title)").eq("user_id", user_id).order("created_at", desc=True)
    if job_id is not None:
        query = query.eq("job_id", job_id)

    resp = query.execute()
    candidates = resp.data or []

    if min_score is not None:
        candidates = [c for c in candidates if (c.get("match_score") or 0) >= min_score]

    return [
        {
            "id": c["id"],
            "jobId": c["job_id"],
            "jobTitle": (c.get("rr_jobs") or {}).get("title"),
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


@router.post("/rr/candidates", status_code=201)
async def upload_candidate(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    jobId: int = Form(...),
    candidateName: str | None = Form(None),
    candidateEmail: str | None = Form(None),
    user: dict = Depends(get_current_user),
):
    db = get_supabase()
    user_id = user["sub"]

    ext = (file.filename or "").rsplit(".", 1)[-1].lower()
    if ext not in ALLOWED_TYPES:
        raise HTTPException(400, f"Unsupported file type. Allowed: {', '.join(ALLOWED_TYPES)}")

    # Check job ownership
    job_resp = db.table("rr_jobs").select("id,title").eq("id", jobId).eq("user_id", user_id).maybe_single().execute()
    if not job_resp.data:
        raise HTTPException(404, "Job not found")

    # Check plan limits
    rr_user = db.table("rr_users").select("plan,analyses_this_month").eq("id", user_id).maybe_single().execute()
    rr_row = rr_user.data or {"plan": "free", "analyses_this_month": 0}
    limits = get_rr_limits(rr_row.get("plan", "free"))
    used = rr_row.get("analyses_this_month", 0) or 0
    if used >= limits["analyses_per_month"]:
        raise HTTPException(403, f"Analysis limit reached ({limits['analyses_per_month']}/month). Please upgrade.")

    # Save file
    upload_dir = _rr_upload_dir()
    import time, random, string
    unique = f"{int(time.time())}_{''.join(random.choices(string.ascii_lowercase, k=6))}"
    file_path = os.path.join(upload_dir, f"{unique}_{file.filename}")
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    # Parse CV text
    try:
        cv_text = parse_file(file_path, ext)
    except Exception:
        cv_text = ""

    name = (candidateName or "").strip() or (file.filename or "").rsplit(".", 1)[0]

    # Insert candidate
    resp = db.table("rr_candidates").insert({
        "job_id": jobId,
        "user_id": user_id,
        "name": name,
        "email": candidateEmail or None,
        "filename": file.filename,
        "file_path": file_path,
        "cv_text": cv_text,
        "status": "pending",
    }).execute()
    candidate = resp.data[0]

    # Increment analysis count
    db.table("rr_users").upsert({
        "id": user_id,
        "plan": rr_row.get("plan", "free"),
        "analyses_this_month": used + 1,
    }, on_conflict="id").execute()

    # Background analysis
    background_tasks.add_task(_run_analysis, candidate["id"])

    return _fmt_candidate(candidate, job_resp.data["title"])


@router.get("/rr/candidates/{candidate_id}")
async def get_candidate(candidate_id: int, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("rr_candidates").select("*, rr_jobs(title)").eq("id", candidate_id).eq("user_id", user_id).maybe_single().execute()
    if not resp.data:
        raise HTTPException(404, "Candidate not found")
    c = resp.data
    job_title = (c.get("rr_jobs") or {}).get("title")
    return _fmt_candidate(c, job_title)


@router.delete("/rr/candidates/{candidate_id}", status_code=204)
async def delete_candidate(candidate_id: int, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("rr_candidates").select("*").eq("id", candidate_id).eq("user_id", user_id).maybe_single().execute()
    if not resp.data:
        raise HTTPException(404, "Candidate not found")
    cand = resp.data
    try:
        if cand.get("file_path") and os.path.exists(cand["file_path"]):
            os.unlink(cand["file_path"])
    except Exception:
        pass
    db.table("rr_candidates").delete().eq("id", candidate_id).execute()


@router.post("/rr/candidates/{candidate_id}/reanalyse")
async def reanalyse_candidate(
    candidate_id: int,
    background_tasks: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("rr_candidates").select("*").eq("id", candidate_id).eq("user_id", user_id).maybe_single().execute()
    if not resp.data:
        raise HTTPException(404, "Candidate not found")

    db.table("rr_candidates").update({"status": "pending"}).eq("id", candidate_id).execute()
    background_tasks.add_task(_run_analysis, candidate_id)

    cand = resp.data
    cand["status"] = "pending"
    return _fmt_candidate(cand)
