from pydantic import BaseModel, Field
from typing import Optional
from enum import Enum


class DocumentStatus(str, Enum):
    pending = "pending"
    processing = "processing"
    indexed = "indexed"
    failed = "failed"


class DocumentMeta(BaseModel):
    id: str
    name: str
    file_type: str
    file_size: int
    status: DocumentStatus
    chunk_count: int = 0
    error_message: Optional[str] = None
    created_at: str
    updated_at: str


class Source(BaseModel):
    document_id: str
    document_name: str
    chunk_text: str
    relevance_score: float
    page_number: Optional[int] = None
    chunk_index: int = 0


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    document_ids: list[str] = Field(default_factory=list)
    session_id: Optional[str] = None
    top_k: int = Field(default=5, ge=1, le=20)


class ChatResponse(BaseModel):
    answer: str
    sources: list[Source]
    confidence: float
    session_id: Optional[str] = None


class IngestResponse(BaseModel):
    document_id: str
    name: str
    file_type: str
    file_size: int
    status: DocumentStatus
    chunk_count: int
    message: str


class DeleteResponse(BaseModel):
    document_id: str
    deleted: bool
    message: str


class HealthResponse(BaseModel):
    status: str
    chroma_connected: bool
    openai_configured: bool
    document_count: int


class ErrorResponse(BaseModel):
    detail: str
