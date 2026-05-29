from typing import Iterator, Optional
from openai import OpenAI

from config import (
    OPENAI_API_KEY,
    EMBEDDING_MODEL,
    CHAT_MODEL,
    TOP_K,
    MAX_CONTEXT_CHARS,
)
from ingest import get_openai_client, get_collection
from models import Source


# ---------------------------------------------------------------------------
# Retrieval
# ---------------------------------------------------------------------------

def embed_query(question: str) -> list[float]:
    client = get_openai_client()
    response = client.embeddings.create(model=EMBEDDING_MODEL, input=[question])
    return response.data[0].embedding


def retrieve(
    question: str,
    document_ids: Optional[list[str]] = None,
    top_k: int = TOP_K,
) -> list[Source]:
    """
    Query ChromaDB for the most relevant chunks.
    Optionally filter to a specific set of document_ids.
    """
    collection = get_collection()
    query_embedding = embed_query(question)

    where_filter: Optional[dict] = None
    if document_ids:
        if len(document_ids) == 1:
            where_filter = {"document_id": document_ids[0]}
        else:
            where_filter = {"document_id": {"$in": document_ids}}

    kwargs: dict = {
        "query_embeddings": [query_embedding],
        "n_results": min(top_k, collection.count() or 1),
        "include": ["documents", "metadatas", "distances"],
    }
    if where_filter:
        kwargs["where"] = where_filter

    results = collection.query(**kwargs)

    sources: list[Source] = []
    if not results or not results.get("ids") or not results["ids"][0]:
        return sources

    ids = results["ids"][0]
    documents = results["documents"][0]
    metadatas = results["metadatas"][0]
    distances = results["distances"][0]

    for doc_text, meta, distance in zip(documents, metadatas, distances):
        # ChromaDB cosine space: distance is 1 - cosine_similarity
        relevance = max(0.0, min(1.0, 1.0 - float(distance)))
        page = meta.get("page_number", -1)
        sources.append(
            Source(
                document_id=str(meta.get("document_id", "")),
                document_name=str(meta.get("document_name", "Unknown")),
                chunk_text=doc_text[:500],
                relevance_score=round(relevance, 4),
                page_number=int(page) if page and int(page) >= 0 else None,
                chunk_index=int(meta.get("chunk_index", 0)),
            )
        )

    return sorted(sources, key=lambda s: s.relevance_score, reverse=True)


def compute_confidence(sources: list[Source]) -> float:
    if not sources:
        return 0.0
    avg = sum(s.relevance_score for s in sources) / len(sources)
    return round(min(avg, 1.0), 4)


# ---------------------------------------------------------------------------
# Prompt construction
# ---------------------------------------------------------------------------

def build_system_prompt(sources: list[Source]) -> str:
    if not sources:
        context = "(No document context available — answer from general knowledge if possible, but state this clearly.)"
    else:
        parts: list[str] = []
        for i, src in enumerate(sources, start=1):
            page_str = f" (page {src.page_number})" if src.page_number else ""
            parts.append(
                f"[Source {i}: {src.document_name}{page_str}]\n{src.chunk_text}"
            )
        context = "\n\n---\n\n".join(parts)

    return (
        "You are an expert AI document assistant. "
        "Answer the user's question using ONLY the document context provided below. "
        "If the answer is not in the context, say so explicitly — do not fabricate information. "
        "Cite your sources inline using [Source N] notation. "
        "Be precise, professional, and concise.\n\n"
        "Document context:\n\n"
        + context
    )


# ---------------------------------------------------------------------------
# Streaming generation
# ---------------------------------------------------------------------------

def stream_answer(
    question: str,
    sources: list[Source],
    history: Optional[list[dict]] = None,
) -> Iterator[str]:
    """
    Yields string tokens from the OpenAI streaming chat completion.
    history: list of {"role": "user"|"assistant", "content": str}
    """
    client = get_openai_client()
    system_prompt = build_system_prompt(sources)

    messages: list[dict] = [{"role": "system", "content": system_prompt}]

    if history:
        # Keep last 10 turns to avoid exceeding context
        for turn in history[-10:]:
            messages.append({"role": turn["role"], "content": turn["content"]})

    messages.append({"role": "user", "content": question})

    stream = client.chat.completions.create(
        model=CHAT_MODEL,
        messages=messages,
        stream=True,
        max_tokens=2048,
        temperature=0.2,
    )

    for chunk in stream:
        delta = chunk.choices[0].delta if chunk.choices else None
        if delta and delta.content:
            yield delta.content


def answer(
    question: str,
    sources: list[Source],
    history: Optional[list[dict]] = None,
) -> str:
    """Non-streaming version — collects full response."""
    return "".join(stream_answer(question, sources, history))
