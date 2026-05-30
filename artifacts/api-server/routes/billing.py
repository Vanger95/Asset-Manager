from __future__ import annotations
import logging
import stripe
from stripe import StripeClient
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from database import get_supabase
from auth import get_current_user
from config import get_settings

router = APIRouter()
logger = logging.getLogger(__name__)


def _stripe() -> StripeClient:
    key = get_settings().stripe_secret_key
    if not key:
        raise HTTPException(503, "Stripe is not configured (missing STRIPE_SECRET_KEY)")
    return StripeClient(key)


def _app_url(request: Request) -> str:
    forwarded_host = request.headers.get("x-forwarded-host") or request.headers.get("host", "localhost")
    proto = request.headers.get("x-forwarded-proto", "https")
    return f"{proto}://{forwarded_host}"


PLAN_PRICE_MAP = {
    "pro": "stripe_pro_price_id",
    "team": "stripe_team_price_id",
}


class CheckoutBody(BaseModel):
    plan: str


@router.post("/billing/checkout")
async def create_checkout(body: CheckoutBody, request: Request, user: dict = Depends(get_current_user)):
    if body.plan not in PLAN_PRICE_MAP:
        raise HTTPException(400, "Invalid plan. Choose 'pro' or 'team'.")

    settings = get_settings()
    price_id = getattr(settings, PLAN_PRICE_MAP[body.plan], "")
    if not price_id:
        raise HTTPException(503, f"Stripe price ID for '{body.plan}' is not configured. Set STRIPE_{'PRO' if body.plan == 'pro' else 'TEAM'}_PRICE_ID.")

    db = get_supabase()
    user_id = user["sub"]
    user_email = user.get("email", "")
    app_url = _app_url(request)

    user_row = db.table("users").select("stripe_customer_id").eq("id", user_id).maybe_single().execute()
    customer_id = (user_row.data or {}).get("stripe_customer_id")

    s = _stripe()

    if not customer_id:
        customer = s.customers.create(email=user_email, metadata={"user_id": user_id})
        customer_id = customer.id
        db.table("users").upsert({"id": user_id, "stripe_customer_id": customer_id}, on_conflict="id").execute()

    session = s.checkout.sessions.create(
        customer=customer_id,
        payment_method_types=["card"],
        mode="subscription",
        line_items=[{"price": price_id, "quantity": 1}],
        success_url=f"{app_url}/billing?success=1&session_id={{CHECKOUT_SESSION_ID}}",
        cancel_url=f"{app_url}/billing?canceled=1",
        subscription_data={"metadata": {"user_id": user_id, "plan": body.plan}},
        allow_promotion_codes=True,
    )

    return {"url": session.url}


@router.post("/billing/portal")
async def billing_portal(request: Request, user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    user_row = db.table("users").select("stripe_customer_id").eq("id", user_id).maybe_single().execute()
    customer_id = (user_row.data or {}).get("stripe_customer_id")

    if not customer_id:
        raise HTTPException(400, "No billing account found. Please subscribe first.")

    s = _stripe()
    portal = s.billing_portal.sessions.create(
        customer=customer_id,
        return_url=f"{_app_url(request)}/billing",
    )
    return {"url": portal.url}


@router.post("/billing/webhook")
async def billing_webhook(request: Request):
    payload = await request.body()
    sig = request.headers.get("stripe-signature", "")
    settings = get_settings()

    if not settings.stripe_webhook_secret:
        logger.warning("STRIPE_WEBHOOK_SECRET not set — skipping signature verification")
        try:
            import json
            event = json.loads(payload)
        except Exception:
            raise HTTPException(400, "Invalid payload")
    else:
        try:
            event = stripe.Webhook.construct_event(payload, sig, settings.stripe_webhook_secret)
        except stripe.SignatureVerificationError as e:
            raise HTTPException(400, f"Invalid signature: {e}")

    db = get_supabase()

    event_type = event["type"] if isinstance(event, dict) else event.type
    data_obj = event["data"]["object"] if isinstance(event, dict) else event.data.object

    if event_type in ("customer.subscription.created", "customer.subscription.updated"):
        user_id = (data_obj.get("metadata") or {}).get("user_id")
        plan = (data_obj.get("metadata") or {}).get("plan", "pro")
        if user_id:
            db.table("users").upsert({
                "id": user_id,
                "plan": plan,
                "plan_status": data_obj.get("status", "active"),
                "stripe_subscription_id": data_obj.get("id"),
            }, on_conflict="id").execute()

    elif event_type == "customer.subscription.deleted":
        user_id = (data_obj.get("metadata") or {}).get("user_id")
        if user_id:
            db.table("users").update({"plan": "free", "plan_status": "active", "stripe_subscription_id": None}).eq("id", user_id).execute()

    elif event_type == "invoice.payment_failed":
        sub_id = data_obj.get("subscription")
        if sub_id:
            db.table("users").update({"plan_status": "past_due"}).eq("stripe_subscription_id", sub_id).execute()

    return {"received": True}


@router.get("/billing/status")
async def billing_status(user: dict = Depends(get_current_user)):
    db = get_supabase()
    user_id = user["sub"]
    user_row = db.table("users").select("plan,plan_status,stripe_customer_id,stripe_subscription_id").eq("id", user_id).maybe_single().execute()
    row = user_row.data or {}
    return {
        "plan": row.get("plan", "free"),
        "planStatus": row.get("plan_status", "active"),
        "stripeCustomerId": row.get("stripe_customer_id"),
        "stripeSubscriptionId": row.get("stripe_subscription_id"),
    }
