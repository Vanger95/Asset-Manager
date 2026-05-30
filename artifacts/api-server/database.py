from supabase import create_client, Client
from functools import lru_cache
from config import get_settings


@lru_cache
def get_supabase() -> Client:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_key:
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_SERVICE_KEY must be set. "
            "Create a project at supabase.com and add them as Replit secrets."
        )
    return create_client(settings.supabase_url, settings.supabase_service_key)
