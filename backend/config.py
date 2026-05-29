import os
from pathlib import Path

# Base directories
BASE_DIR = Path(__file__).parent
UPLOAD_DIR = BASE_DIR / "uploads"
CHROMA_DIR = BASE_DIR / "chroma_db"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
CHROMA_DIR.mkdir(parents=True, exist_ok=True)

# OpenAI
OPENAI_API_KEY: str = os.environ.get("OPENAI_API_KEY", "")
EMBEDDING_MODEL: str = "text-embedding-3-small"
CHAT_MODEL: str = "gpt-4o-mini"

# ChromaDB
CHROMA_COLLECTION_NAME: str = "documents"

# Chunking
CHUNK_SIZE: int = 1000
CHUNK_OVERLAP: int = 200
MIN_CHUNK_LENGTH: int = 30

# Retrieval
TOP_K: int = 5
MAX_CONTEXT_CHARS: int = 8000

# Upload
MAX_UPLOAD_BYTES: int = 50 * 1024 * 1024  # 50 MB
ALLOWED_EXTENSIONS: set[str] = {"pdf", "csv", "txt", "docx", "xlsx"}

# Server
API_PREFIX: str = "/api"
CORS_ORIGINS: list[str] = ["*"]
