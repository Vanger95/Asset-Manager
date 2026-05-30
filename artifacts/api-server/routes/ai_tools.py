from __future__ import annotations
import logging
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Literal
from openai import AsyncOpenAI
from database import get_supabase
from auth import get_current_user
from config import get_settings
from chroma import get_collection

router = APIRouter()
logger = logging.getLogger(__name__)

_openai: AsyncOpenAI | None = None


def _get_openai() -> AsyncOpenAI:
    global _openai
    if _openai is None:
        _openai = AsyncOpenAI(api_key=get_settings().openai_api_key)
    return _openai


TOOL_PROMPTS: dict[str, str] = {
    "summarise": (
        "You are an expert document analyst. Summarise the provided document(s) clearly and concisely.\n\n"
        "Format your response as:\n\n## Executive Summary\n(2-3 sentence overview)\n\n"
        "## Key Points\n- point 1\n- point 2\n...\n\n"
        "## Important Details\n(notable facts, figures, dates)\n\n## Conclusions\n(main takeaways)"
    ),
    "key-points": (
        "You are an expert document analyst. Extract all key points, facts, figures, and critical information "
        "from the provided document(s). Format with clear categories, bullet lists, and important numbers or dates. "
        "Be thorough and precise."
    ),
    "find-risks": (
        "You are a risk analysis expert. Carefully review the provided document(s) and identify all risks.\n\n"
        "Format as:\n\n## Critical Risks\n## Moderate Risks\n## Minor Concerns\n## Recommendations"
    ),
    "extract-actions": (
        "You are a project management expert. Extract all action items, tasks, commitments, and deadlines.\n\n"
        "For each action item: What needs to be done, who is responsible, deadline (if mentioned), priority. "
        "Format as a structured list."
    ),
    "analyse-data": (
        "You are a data analyst. Analyse the data in the provided document(s).\n\n"
        "Format as:\n\n## Data Overview\n## Key Statistics\n## Trends & Patterns\n## Anomalies\n## Business Insights"
    ),
    "compare": (
        "You are a document comparison expert. Compare the provided documents thoroughly.\n\n"
        "Format as:\n\n## Document Summaries\n## Key Similarities\n## Key Differences\n## Conflicts\n## Summary"
    ),
    "generate-report": (
        "You are a senior business analyst. Generate a comprehensive professional business report.\n\n"
        "Format as:\n\n# Report Title\n## Executive Summary\n## Background & Context\n"
        "## Key Findings\n## Analysis\n## Conclusions\n## Recommendations\n\n"
        "Write in a professional, clear business style."
    ),
}

ToolName = Literal[
    "summarise", "key-points", "find-risks",
    "extract-actions", "analyse-data", "compare", "generate-report"
]


class AIToolsBody(BaseModel):
    tool: ToolName
    documentIds: list[int]
    customPrompt: str | None = None


@router.post("/ai/tools")
async def run_ai_tool(body: AIToolsBody, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]

    if not body.documentIds or len(body.documentIds) > 5:
        raise HTTPException(400, "Provide between 1 and 5 document IDs")

    docs_resp = db.table("documents").select("id,filename,status").in_("id", body.documentIds).eq("user_id", user_id).execute()
    docs = docs_resp.data or []

    if not docs:
        raise HTTPException(404, "No documents found")

    not_indexed = [d["filename"] for d in docs if d["status"] != "indexed"]
    if not_indexed:
        raise HTTPException(400, f"Documents not yet indexed: {', '.join(not_indexed)}")

    MAX_CHARS_PER_DOC = 12000
    context_parts: list[str] = []

    try:
        collection = get_collection(user_id)
        for doc in docs:
            doc_id = doc["id"]
            results = collection.get(where={"doc_id": doc_id}, include=["documents", "metadatas"])
            chunks_texts: list[str] = []
            if results and results.get("ids"):
                pairs = sorted(
                    zip(results["metadatas"], results["documents"]),
                    key=lambda x: x[0].get("chunk_index", 0)
                )
                chunks_texts = [text for _, text in pairs[:60]]

            text = "\n\n".join(chunks_texts)
            if len(text) > MAX_CHARS_PER_DOC:
                text = text[:MAX_CHARS_PER_DOC] + "\n\n[... content truncated for length ...]"

            context_parts.append(f"=== DOCUMENT: {doc['filename']} ===\n{text}")
    except Exception as e:
        logger.error(f"ChromaDB fetch error: {e}")
        raise HTTPException(500, "Failed to retrieve document content")

    context = "\n\n---\n\n".join(context_parts)
    user_message = f"{body.customPrompt}\n\n{context}" if body.customPrompt else context

    client = _get_openai()
    completion = await client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": TOOL_PROMPTS[body.tool]},
            {"role": "user", "content": user_message},
        ],
        max_tokens=2000,
        temperature=0.3,
    )

    result = completion.choices[0].message.content or "No result generated."
    return {"result": result, "tool": body.tool, "documentNames": [d["filename"] for d in docs]}
