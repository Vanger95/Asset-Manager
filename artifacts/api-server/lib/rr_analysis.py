from __future__ import annotations
import json
import logging
from openai import AsyncOpenAI
from config import get_settings

logger = logging.getLogger(__name__)

_openai: AsyncOpenAI | None = None


def _get_openai() -> AsyncOpenAI:
    global _openai
    if _openai is None:
        _openai = AsyncOpenAI(api_key=get_settings().openai_api_key)
    return _openai


async def analyze_cv(cv_text: str, job_title: str, job_description: str | None) -> dict:
    client = _get_openai()
    jd = job_description.strip() if job_description else f"Role: {job_title}"

    prompt = f"""You are an expert technical recruiter. Analyze the candidate's CV against the job description below.

JOB TITLE: {job_title}
JOB DESCRIPTION:
{jd}

CANDIDATE CV:
{cv_text[:8000]}

Respond with a JSON object exactly matching this schema:
{{
  "matchScore": <integer 0-100, overall fit>,
  "summary": "<2-3 sentence summary of the candidate>",
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "weaknesses": ["<weakness 1>", "<weakness 2>"],
  "matchedSkills": ["<skill the candidate has that matches>"],
  "missingSkills": ["<required skill the candidate lacks>"],
  "interviewQuestions": ["<question 1>", "<question 2>", "<question 3>"],
  "recommendation": "<one of: Strong Hire | Hire | Maybe | Pass | Strong Pass>"
}}

Be specific, evidence-based, and concise. Return ONLY valid JSON."""

    response = await client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.3,
        response_format={"type": "json_object"},
    )

    raw = response.choices[0].message.content or "{}"

    try:
        parsed = json.loads(raw)
        return {
            "match_score": max(0, min(100, int(parsed.get("matchScore", 0)))),
            "summary": parsed.get("summary", ""),
            "strengths": parsed.get("strengths", []) if isinstance(parsed.get("strengths"), list) else [],
            "weaknesses": parsed.get("weaknesses", []) if isinstance(parsed.get("weaknesses"), list) else [],
            "matched_skills": parsed.get("matchedSkills", []) if isinstance(parsed.get("matchedSkills"), list) else [],
            "missing_skills": parsed.get("missingSkills", []) if isinstance(parsed.get("missingSkills"), list) else [],
            "interview_questions": parsed.get("interviewQuestions", []) if isinstance(parsed.get("interviewQuestions"), list) else [],
            "recommendation": parsed.get("recommendation", "Maybe"),
        }
    except (json.JSONDecodeError, ValueError) as e:
        logger.error(f"Failed to parse CV analysis JSON: {e}\nRaw: {raw}")
        raise ValueError("AI analysis returned invalid JSON")
