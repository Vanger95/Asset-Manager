from __future__ import annotations
import asyncio
from typing import AsyncIterator
from openai import AsyncOpenAI
from config import get_settings
from database import get_supabase
from chroma import upsert_chunks, query_chunks
from lib.file_parser import parse_file
import logging

logger = logging.getLogger(__name__)

CHUNK_SIZE = 1000
CHUNK_OVERLAP = 200
TOP_K = 5
EMBEDDING_MODEL = "text-embedding-3-small"
CHAT_MODEL = "gpt-4o-mini"

_openai: AsyncOpenAI | None = None


def _get_openai() -> AsyncOpenAI:
    global _openai
    if _openai is None:
        _openai = AsyncOpenAI(api_key=get_settings().openai_api_key)
    return _openai


def chunk_text(text: str, size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    chunks = []
    start = 0
    while start < len(text):
        end = min(start + size, len(text))
        chunk = text[start:end].strip()
        if len(chunk) > 20:
            chunks.append(chunk)
        start += size - overlap
        if start >= len(text):
            break
    return chunks


async def embed_text(text: str) -> list[float]:
    client = _get_openai()
    response = await client.embeddings.create(model=EMBEDDING_MODEL, input=text)
    return response.data[0].embedding


async def embed_batch(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    client = _get_openai()
    BATCH = 100
    all_embeddings: list[list[float]] = []
    for i in range(0, len(texts), BATCH):
        batch = texts[i : i + BATCH]
        response = await client.embeddings.create(model=EMBEDDING_MODEL, input=batch)
        all_embeddings.extend([item.embedding for item in response.data])
    return all_embeddings


async def index_document(user_id: str, doc_id: int, file_path: str, file_type: str) -> int:
    db = get_supabase()

    try:
        text = parse_file(file_path, file_type)
    except Exception as e:
        db.table("documents").update({"status": "failed", "error_message": str(e)}).eq("id", doc_id).execute()
        raise

    chunks = chunk_text(text)
    logger.info(f"Indexing doc {doc_id} for user {user_id}: {len(chunks)} chunks")

    if not chunks:
        db.table("documents").update({"status": "indexed", "chunk_count": 0}).eq("id", doc_id).execute()
        return 0

    embeddings = await embed_batch(chunks)
    upsert_chunks(user_id, doc_id, chunks, embeddings)

    db.table("documents").update({"status": "indexed", "chunk_count": len(chunks)}).eq("id", doc_id).execute()
    return len(chunks)


async def retrieve_relevant_chunks(
    user_id: str,
    doc_ids: list[int],
    question: str,
) -> list[dict]:
    query_embedding = await embed_text(question)
    return query_chunks(user_id, doc_ids, query_embedding, top_k=TOP_K)


SYSTEM_PROMPT = """You are FileMind AI — an expert document analyst. Answer questions based ONLY on the provided context documents.

Rules:
- Only use information from the provided documents
- Cite your sources using [Source N] notation where N is the source number
- If the answer is not in the documents, say so clearly
- Be concise and precise
- Use markdown formatting for clarity"""


async def stream_answer(
    question: str,
    chunks: list[dict],
    history: list[dict],
    doc_names: dict[int, str],
) -> AsyncIterator[str]:
    client = _get_openai()

    context_parts = []
    for i, chunk in enumerate(chunks, 1):
        doc_name = doc_names.get(chunk.get("doc_id"), f"Document {chunk.get('doc_id')}")
        context_parts.append(f"[Source {i}] {doc_name}:\n{chunk['text']}")

    context = "\n\n---\n\n".join(context_parts) if context_parts else "No relevant documents found."

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]

    for msg in history[-18:]:
        messages.append({"role": msg["role"], "content": msg["content"]})

    user_content = f"Context:\n{context}\n\nQuestion: {question}"
    messages.append({"role": "user", "content": user_content})

    stream = await client.chat.completions.create(
        model=CHAT_MODEL,
        messages=messages,
        stream=True,
        max_tokens=1500,
        temperature=0.2,
    )

    async for chunk in stream:
        delta = chunk.choices[0].delta
        if delta and delta.content:
            yield delta.content


def compute_confidence(chunks: list[dict]) -> float:
    if not chunks:
        return 0.0
    scores = [c.get("relevance_score", 0.0) for c in chunks]
    avg = sum(scores) / len(scores)
    return round(avg, 3)
