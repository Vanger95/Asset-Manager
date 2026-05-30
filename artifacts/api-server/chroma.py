from __future__ import annotations
import chromadb
from chromadb import Collection
from functools import lru_cache
import os

_client: chromadb.PersistentClient | None = None


def get_client() -> chromadb.PersistentClient:
    global _client
    if _client is None:
        data_path = os.path.join(os.path.dirname(__file__), "chroma_data")
        os.makedirs(data_path, exist_ok=True)
        _client = chromadb.PersistentClient(path=data_path)
    return _client


def get_collection(user_id: str) -> Collection:
    client = get_client()
    safe_id = user_id.replace("-", "_")
    name = f"user_{safe_id}"
    return client.get_or_create_collection(
        name=name,
        metadata={"hnsw:space": "cosine"},
    )


def upsert_chunks(
    user_id: str,
    doc_id: int,
    chunks: list[str],
    embeddings: list[list[float]],
) -> None:
    if not chunks:
        return
    collection = get_collection(user_id)
    ids = [f"doc{doc_id}_chunk{i}" for i in range(len(chunks))]
    metadatas = [{"doc_id": doc_id, "chunk_index": i} for i in range(len(chunks))]
    collection.upsert(ids=ids, documents=chunks, embeddings=embeddings, metadatas=metadatas)


def delete_document_chunks(user_id: str, doc_id: int) -> None:
    try:
        collection = get_collection(user_id)
        results = collection.get(where={"doc_id": doc_id})
        if results and results.get("ids"):
            collection.delete(ids=results["ids"])
    except Exception:
        pass


def query_chunks(
    user_id: str,
    doc_ids: list[int],
    query_embedding: list[float],
    top_k: int = 5,
) -> list[dict]:
    collection = get_collection(user_id)

    count = collection.count()
    if count == 0:
        return []

    try:
        where: dict = {"doc_id": {"$in": doc_ids}} if doc_ids else {}
        results = collection.query(
            query_embeddings=[query_embedding],
            n_results=min(top_k, count),
            where=where if where else None,
            include=["documents", "metadatas", "distances"],
        )

        chunks = []
        if results and results.get("ids") and results["ids"][0]:
            for i, chunk_id in enumerate(results["ids"][0]):
                distance = results["distances"][0][i] if results.get("distances") else 1.0
                relevance = max(0.0, 1.0 - distance)
                chunks.append({
                    "chunk_id": chunk_id,
                    "text": results["documents"][0][i],
                    "doc_id": results["metadatas"][0][i].get("doc_id"),
                    "chunk_index": results["metadatas"][0][i].get("chunk_index", 0),
                    "relevance_score": round(relevance, 4),
                })
        return chunks
    except Exception:
        return []


def count_user_chunks(user_id: str) -> int:
    try:
        collection = get_collection(user_id)
        return collection.count()
    except Exception:
        return 0
