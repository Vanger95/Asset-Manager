from fastapi import APIRouter, Depends
from database import get_supabase
from auth import get_current_user

router = APIRouter()


@router.get("/rr/analytics")
async def rr_analytics(user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]

    jobs_resp = db.table("rr_jobs").select("id").eq("user_id", user_id).execute()
    job_ids = [j["id"] for j in (jobs_resp.data or [])]

    if not job_ids:
        return {
            "totalJobs": 0,
            "totalCandidates": 0,
            "averageScore": None,
            "scoreDistribution": [],
            "topSkills": [],
            "recommendations": {},
        }

    cands_resp = db.table("rr_candidates").select("match_score,matched_skills,recommendation").in_("job_id", job_ids).execute()
    candidates = cands_resp.data or []

    scored = [c for c in candidates if c.get("match_score") is not None]
    avg_score = round(sum(c["match_score"] for c in scored) / len(scored)) if scored else None

    buckets = {"0-25": 0, "26-50": 0, "51-75": 0, "76-100": 0}
    for c in scored:
        s = c["match_score"]
        if s <= 25:
            buckets["0-25"] += 1
        elif s <= 50:
            buckets["26-50"] += 1
        elif s <= 75:
            buckets["51-75"] += 1
        else:
            buckets["76-100"] += 1

    skill_counts: dict[str, int] = {}
    for c in candidates:
        for skill in (c.get("matched_skills") or []):
            skill_counts[skill] = skill_counts.get(skill, 0) + 1

    top_skills = sorted(skill_counts.items(), key=lambda x: x[1], reverse=True)[:10]

    rec_counts: dict[str, int] = {}
    for c in candidates:
        rec = c.get("recommendation") or "Unknown"
        rec_counts[rec] = rec_counts.get(rec, 0) + 1

    return {
        "totalJobs": len(job_ids),
        "totalCandidates": len(candidates),
        "averageScore": avg_score,
        "scoreDistribution": [{"range": k, "count": v} for k, v in buckets.items()],
        "topSkills": [{"skill": k, "count": v} for k, v in top_skills],
        "recommendations": rec_counts,
    }
