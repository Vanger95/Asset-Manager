---
name: Stripe StripeClient API
description: stripe-python v5+ (installed as 15.2.0) removed stripe.Stripe; the correct class is stripe.StripeClient.
---

# Stripe StripeClient API

## Rule

Use `from stripe import StripeClient` and `StripeClient(api_key)` — not `stripe.Stripe(api_key)`.

**Why:** stripe-python v5 renamed the client class. `stripe.Stripe` no longer exists as a public attribute; accessing it raises `AttributeError`. The installed version in this repo is **15.2.0**.

**How to apply:**
```python
from stripe import StripeClient

def _stripe() -> StripeClient:
    return StripeClient(api_key)
```

The instance exposes the same sub-resources: `s.customers.create(...)`, `s.checkout.sessions.create(...)`, `s.billing_portal.sessions.create(...)`.

`stripe.Webhook.construct_event(payload, sig, secret)` still works as a module-level call — it has not moved.
