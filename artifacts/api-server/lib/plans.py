from config import get_settings

PLAN_LIMITS = {
    "free": {
        "max_documents": 10,
        "max_queries_per_month": 50,
        "max_storage_bytes": 50 * 1024 * 1024,
    },
    "pro": {
        "max_documents": 500,
        "max_queries_per_month": 5000,
        "max_storage_bytes": 2 * 1024 * 1024 * 1024,
    },
    "team": {
        "max_documents": 2000,
        "max_queries_per_month": 20000,
        "max_storage_bytes": 20 * 1024 * 1024 * 1024,
    },
}

RR_PLAN_LIMITS = {
    "free": {"analyses_per_month": 5, "active_jobs": 2},
    "pro": {"analyses_per_month": 100, "active_jobs": 20},
    "agency": {"analyses_per_month": 1000, "active_jobs": 999},
}


def get_limits(plan: str) -> dict:
    return PLAN_LIMITS.get(plan, PLAN_LIMITS["free"])


def get_rr_limits(plan: str) -> dict:
    return RR_PLAN_LIMITS.get(plan, RR_PLAN_LIMITS["free"])
