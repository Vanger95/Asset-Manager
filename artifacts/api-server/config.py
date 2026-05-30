from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    supabase_url: str = ""
    supabase_service_key: str = ""
    supabase_anon_key: str = ""
    supabase_jwt_secret: str = ""

    openai_api_key: str = ""

    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_pro_price_id: str = ""
    stripe_team_price_id: str = ""
    stripe_rr_pro_price_id: str = ""
    stripe_rr_agency_price_id: str = ""

    port: int = 8080
    base_path: str = "/"

    upload_dir: str = "uploads"

    plan_free_max_docs: int = 10
    plan_free_max_queries: int = 50
    plan_pro_max_docs: int = 500
    plan_pro_max_queries: int = 5000
    plan_team_max_docs: int = 2000
    plan_team_max_queries: int = 20000

    rr_free_analyses: int = 5
    rr_pro_analyses: int = 100
    rr_agency_analyses: int = 1000


@lru_cache
def get_settings() -> Settings:
    return Settings()
