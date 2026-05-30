import { Router, Request, Response } from "express";
import { getAuth } from "@clerk/express";
import { db, rrUsersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  getUncachableStripeClient,
  getStripeSecretKey,
} from "../lib/stripeClient";
import { getOrCreateRrUser, RR_PLAN_LIMITS } from "../middlewares/rrUsageLimit";
import { logger } from "../lib/logger";

const router = Router();

function getAppUrl(req: Request): string {
  const host = req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost";
  const proto = req.headers["x-forwarded-proto"] ?? "https";
  return `${proto}://${host}`;
}

async function getPriceIdForPlan(plan: "pro" | "agency"): Promise<string> {
  const stripe = await getUncachableStripeClient();
  const products = await stripe.products.search({
    query: `metadata["plan"]:"${plan}" AND metadata["tier"]:"recruitrank" AND active:"true"`,
  });
  if (!products.data.length) {
    throw new Error(
      `No active Stripe product for plan "${plan}". Run the seed-rr-products script first.`
    );
  }
  const prices = await stripe.prices.list({
    product: products.data[0].id,
    active: true,
    limit: 1,
  });
  if (!prices.data.length) {
    throw new Error(`No active Stripe price for plan "${plan}".`);
  }
  return prices.data[0].id;
}

// GET /rr/billing/status
router.get("/rr/billing/status", async (req: any, res: any) => {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const rrUser = await getOrCreateRrUser(userId);
    const plan =
      (rrUser.plan as keyof typeof RR_PLAN_LIMITS) in RR_PLAN_LIMITS
        ? (rrUser.plan as keyof typeof RR_PLAN_LIMITS)
        : "free";
    const limits = RR_PLAN_LIMITS[plan];

    res.json({
      plan: rrUser.plan,
      planStatus: rrUser.planStatus,
      planExpiresAt: rrUser.planExpiresAt?.toISOString() ?? null,
      hasStripeCustomer: Boolean(rrUser.stripeCustomerId),
      analysesUsed: rrUser.analysesThisMonth,
      analysesLimit: limits.analysesPerMonth,
      analysesResetAt: rrUser.analysesResetAt.toISOString(),
      activeJobsLimit: limits.activeJobs === Infinity ? null : limits.activeJobs,
    });
  } catch (err) {
    req.log.error({ err }, "rrBilling.status failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /rr/billing/checkout
router.post("/rr/billing/checkout", async (req: any, res: any) => {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { plan } = req.body as { plan?: string };
  if (!plan || !["pro", "agency"].includes(plan)) {
    res.status(400).json({ error: "Invalid plan. Choose 'pro' or 'agency'." });
    return;
  }

  try {
    const rrUser = await getOrCreateRrUser(userId);
    const stripe = await getUncachableStripeClient();
    const appUrl = getAppUrl(req);

    let customerId = rrUser.stripeCustomerId ?? undefined;
    if (!customerId) {
      const customer = await stripe.customers.create({
        metadata: { clerkUserId: userId },
      });
      customerId = customer.id;
      await db
        .update(rrUsersTable)
        .set({ stripeCustomerId: customerId })
        .where(eq(rrUsersTable.clerkUserId, userId));
    }

    const priceId = await getPriceIdForPlan(plan as "pro" | "agency");

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      mode: "subscription",
      success_url: `${appUrl}/recruit-rank/billing?success=1`,
      cancel_url: `${appUrl}/recruit-rank/billing?canceled=1`,
      subscription_data: {
        metadata: { clerkUserId: userId, plan },
      },
      allow_promotion_codes: true,
    });

    res.json({ url: session.url });
  } catch (err: any) {
    req.log.error({ err }, "rrBilling.checkout failed");
    res.status(500).json({ error: err.message ?? "Failed to create checkout session" });
  }
});

// POST /rr/billing/portal
router.post("/rr/billing/portal", async (req: any, res: any) => {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const rrUser = await getOrCreateRrUser(userId);
    if (!rrUser.stripeCustomerId) {
      res.status(400).json({ error: "No billing account found. Please subscribe first." });
      return;
    }

    const stripe = await getUncachableStripeClient();
    const appUrl = getAppUrl(req);

    const portal = await stripe.billingPortal.sessions.create({
      customer: rrUser.stripeCustomerId,
      return_url: `${appUrl}/recruit-rank/billing`,
    });

    res.json({ url: portal.url });
  } catch (err: any) {
    req.log.error({ err }, "rrBilling.portal failed");
    res.status(500).json({ error: err.message ?? "Failed to open billing portal" });
  }
});

export default router;

// Webhook handler — registered in app.ts BEFORE express.json() with express.raw() body
export async function rrBillingWebhookRoute(
  req: Request,
  res: Response
): Promise<void> {
  const sig = req.headers["stripe-signature"];
  if (!sig || !Buffer.isBuffer(req.body)) {
    res.status(400).json({ error: "Invalid webhook request" });
    return;
  }

  try {
    const stripe = await getUncachableStripeClient();
    const secretKey = await getStripeSecretKey();
    const sigStr = Array.isArray(sig) ? sig[0] : sig;

    // Use the Stripe webhook secret from environment if set, otherwise fall back
    // to constructing without verification (dev only — set STRIPE_WEBHOOK_SECRET in prod)
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? secretKey;

    const event = stripe.webhooks.constructEvent(
      req.body,
      sigStr,
      webhookSecret
    );

    await handleRrStripeEvent(event);
    res.json({ received: true });
  } catch (err) {
    logger.error({ err }, "RR billing webhook error");
    res.status(400).json({ error: "Webhook processing failed" });
  }
}

async function handleRrStripeEvent(event: any): Promise<void> {
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const sub = event.data.object;
      const clerkUserId = sub.metadata?.clerkUserId as string | undefined;
      const plan = (sub.metadata?.plan as "pro" | "agency") ?? "pro";
      if (!clerkUserId) break;

      await db
        .update(rrUsersTable)
        .set({
          plan,
          planStatus: sub.status,
          stripeSubscriptionId: sub.id,
          planExpiresAt: new Date(sub.current_period_end * 1000),
        })
        .where(eq(rrUsersTable.clerkUserId, clerkUserId));
      break;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object;
      const clerkUserId = sub.metadata?.clerkUserId as string | undefined;
      if (!clerkUserId) break;

      await db
        .update(rrUsersTable)
        .set({ plan: "free", planStatus: "active", stripeSubscriptionId: null })
        .where(eq(rrUsersTable.clerkUserId, clerkUserId));
      break;
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object;
      const subId =
        typeof invoice.subscription === "string" ? invoice.subscription : null;
      if (subId) {
        await db
          .update(rrUsersTable)
          .set({ planStatus: "past_due" })
          .where(eq(rrUsersTable.stripeSubscriptionId, subId));
      }
      break;
    }
  }
}
