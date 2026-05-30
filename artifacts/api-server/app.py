import os
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import chroma

from routes.documents import router as documents_router
from routes.sessions import router as sessions_router
from routes.chat import router as chat_router
from routes.analytics import router as analytics_router
from routes.ai_tools import router as ai_tools_router
from routes.billing import router as billing_router
from routes.rr_jobs import router as rr_jobs_router
from routes.rr_candidates import router as rr_candidates_router
from routes.rr_analytics import router as rr_analytics_router
from routes.rr_billing import router as rr_billing_router
from routes.users import router as users_router
from routes.audit import router as audit_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting up — initialising ChromaDB")
    try:
        chroma.get_client()
        logger.info("ChromaDB ready")
    except Exception as e:
        logger.error(f"ChromaDB init failed: {e}")
    yield
    logger.info("Shutting down")


app = FastAPI(
    title="FileMind AI API",
    version="2.0.0",
    description="FileMind AI + RecruitRank API — FastAPI + Supabase + ChromaDB",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "FileMind AI API v2"}


app.include_router(documents_router, prefix="/api")
app.include_router(sessions_router, prefix="/api")
app.include_router(chat_router, prefix="/api")
app.include_router(analytics_router, prefix="/api")
app.include_router(ai_tools_router, prefix="/api")
app.include_router(billing_router, prefix="/api")
app.include_router(rr_jobs_router, prefix="/api")
app.include_router(rr_candidates_router, prefix="/api")
app.include_router(rr_analytics_router, prefix="/api")
app.include_router(rr_billing_router, prefix="/api")
app.include_router(users_router, prefix="/api")
app.include_router(audit_router, prefix="/api")
