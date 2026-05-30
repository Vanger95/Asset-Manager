from __future__ import annotations
import logging
import stripe
from stripe import StripeClient
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from database import get_supabase
from auth import get_current_user
from config import get_settings
from lib.plans import get_rr_limits

router = APIRouter()
logger = logging.getLogger(__name__)


def _stripe() -> StripeClient:
    key = get_settings().stripe_secret_key
    if not key:
        raise HTTPException(503, "Stripe is not configured")
    return StripeClient(key)


def _app_url(request: Request) -> str:
    host = request.headers.get("x-forwarded-host") or request.headers.get("host", "localhost")
    proto = request.headers.get("x-forwarded-proto", "https")
    return f"{proto}://{host}"


RR_PRICE_MAP = {
    "pro": "stripe_rr_pro_price_id",
    "agency": "stripe_rr_agency_price_id",
}


class RRCheckoutBody(BaseModel):
    plan: str


@router.get("/rr/billing/status")
async def rr_billing_status(user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    resp = db.table("rr_users").select("*").eq("id", user_id).maybe_single().execute()
    row = resp.data or {"plan": "free", "analyses_this_month": 0}
    plan = row.get("plan", "free")
    limits = get_rr_limits(plan)
    return {
        "plan": plan,
        "planStatus": row.get("plan_status", "active"),
        "planExpiresAt": row.get("plan_expires_at"),
        "hasStripeCustomer": bool(row.get("stripe_customer_id")),
        "analysesUsed": row.get("analyses_this_month", 0) or 0,
        "analysesLimit": limits["analyses_per_month"],
        "activeJobsLimit": limits["active_jobs"],
    }


@router.post("/rr/billing/checkout")
async def rr_checkout(body: RRCheckoutBody, request: Request, user: dict = Depends(get_current_user)):
    if body.plan not in RR_PRICE_MAP:
        raise HTTPException(400, "Invalid plan. Choose 'pro' or 'agency'.")

    settings = get_settings()
    price_id = getattr(settings, RR_PRICE_MAP[body.plan], "")
    if not price_id:
        raise HTTPException(503, f"Stripe price ID for RR '{body.plan}' is not configured.")

    db = get_supabase()
    user_id = user["sub"]
    app_url = _app_url(request)

    rr_resp = db.table("rr_users").select("stripe_customer_id").eq("id", user_id).maybe_single().execute()
    customer_id = (rr_resp.data or {}).get("stripe_customer_id")

    s = _stripe()
    if not customer_id:
        customer = s.customers.create(metadata={"user_id": user_id})
        customer_id = customer.id
        db.table("rr_users").upsert({"id": user_id, "stripe_customer_id": customer_id}, on_conflict="id").execute()

    session = s.checkout.sessions.create(
        customer=customer_id,
        payment_method_types=["card"],
        line_items=[{"price": price_id, "quantity": 1}],
        mode="subscription",
        success_url=f"{app_url}/recruit-rank/billing?success=1",
        cancel_url=f"{app_url}/recruit-rank/billing?canceled=1",
        subscription_data={"metadata": {"user_id": user_id, "plan": body.plan, "tier": "recruitrank"}},
        allow_promotion_codes=True,
    )
    return {"url": session.url}


@router.post("/rr/billing/portal")
async def rr_portal(request: Request, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    rr_resp = db.table("rr_users").select("stripe_customer_id").eq("id", user_id).maybe_single().execute()
    customer_id = (rr_resp.data or {}).get("stripe_customer_id")
    if not customer_id:
        raise HTTPException(400, "No billing account found. Please subscribe first.")
    s = _stripe()
    portal = s.billing_portal.sessions.create(
        customer=customer_id,
        return_url=f"{_app_url(request)}/recruit-rank/billing",
    )
    return {"url": portal.url}


@router.post("/rr/billing/webhook")
async def rr_webhook(request: Request):
    payload = await request.body()
    sig = request.headers.get("stripe-signature", "")
    settings = get_settings()

    if not settings.stripe_webhook_secret:
        raise HTTPException(503, "Webhook not configured: STRIPE_WEBHOOK_SECRET is missing.")
    try:
        event = stripe.Webhook.construct_event(payload, sig, settings.stripe_webhook_secret)
    except stripe.SignatureVerificationError as e:
        raise HTTPException(400, f"Invalid signature: {e}")

    db = get_supabase()
    event_type = event["type"] if isinstance(event, dict) else event.type
    data_obj = event["data"]["object"] if isinstance(event, dict) else event.data.object

    meta = data_obj.get("metadata") or {}
    if meta.get("tier") != "recruitrank":
        return {"received": True}

    user_id = meta.get("user_id")
    if not user_id:
        return {"received": True}

    if event_type in ("customer.subscription.created", "customer.subscription.updated"):
        plan = meta.get("plan", "pro")
        db.table("rr_users").upsert({
            "id": user_id,
            "plan": plan,
            "plan_status": data_obj.get("status", "active"),
            "stripe_subscription_id": data_obj.get("id"),
        }, on_conflict="id").execute()

    elif event_type == "customer.subscription.deleted":
        db.table("rr_users").update({"plan": "free", "plan_status": "active", "stripe_subscription_id": None}).eq("id", user_id).execute()

    elif event_type == "invoice.payment_failed":
        sub_id = data_obj.get("subscription")
        if sub_id:
            db.table("rr_users").update({"plan_status": "past_due"}).eq("stripe_subscription_id", sub_id).execute()

    return {"received": True}
