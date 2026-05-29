import { Router, type IRouter } from "express";
import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { db, usersTable, subscriptionsTable, auditLogsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { PLANS } from "../lib/plans";

const router: IRouter = Router();

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new Stripe(key) as any;
}

function getAppUrl(req: import("express").Request): string {
  const host = req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost";
  const proto = req.headers["x-forwarded-proto"] ?? "https";
  return `${proto}://${host}`;
}

// POST /billing/checkout — create Stripe Checkout session
router.post("/billing/checkout", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;
  const { plan } = req.body as { plan: "pro" | "team" };

  if (!["pro", "team"].includes(plan)) {
    res.status(400).json({ error: "Invalid plan. Choose 'pro' or 'team'." });
    return;
  }

  const planConfig = PLANS[plan];
  if (!planConfig.priceId) {
    res.status(503).json({ error: `Stripe price ID for '${plan}' is not configured.` });
    return;
  }

  const stripe = getStripe();
  const appUrl = getAppUrl(req);

  // Create or reuse Stripe customer
  let customerId = user.stripeCustomerId ?? undefined;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user.email,
      name: user.name || undefined,
      metadata: { userId: String(user.id), clerkId: user.clerkId },
    });
    customerId = customer.id;
    await db.update(usersTable).set({ stripeCustomerId: customerId }).where(eq(usersTable.id, user.id));
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    payment_method_types: ["card"],
    mode: "subscription",
    line_items: [{ price: planConfig.priceId, quantity: 1 }],
    success_url: `${appUrl}/billing?success=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:  `${appUrl}/billing?canceled=1`,
    subscription_data: {
      metadata: { userId: String(user.id), plan },
    },
    allow_promotion_codes: true,
  });

  await db.insert(auditLogsTable).values({
    userId: user.id,
    userEmail: user.email,
    action: "billing_checkout_started",
    resourceType: "subscription",
    metadata: { plan, sessionId: session.id },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"] ?? null,
  });

  res.json({ url: session.url });
});

// POST /billing/portal — create Stripe Customer Portal session
router.post("/billing/portal", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;

  if (!user.stripeCustomerId) {
    res.status(400).json({ error: "No billing account found. Please subscribe first." });
    return;
  }

  const stripe = getStripe();
  const appUrl = getAppUrl(req);

  const session = await stripe.billingPortal.sessions.create({
    customer: user.stripeCustomerId,
    return_url: `${appUrl}/billing`,
  });

  res.json({ url: session.url });
});

// POST /billing/webhook — Stripe webhook handler (raw body required)
router.post(
  "/billing/webhook",
  // Raw body needed for Stripe signature verification
  (req, res, next) => {
    let data = "";
    req.setEncoding("latin1");
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      (req as any).rawBody = Buffer.from(data, "latin1");
      next();
    });
  },
  async (req, res): Promise<void> => {
    const sig = req.headers["stripe-signature"];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret || !sig) {
      res.status(400).json({ error: "Missing webhook secret or signature" });
      return;
    }

    let event: Stripe.Event;
    try {
      const stripe = getStripe();
      event = stripe.webhooks.constructEvent((req as any).rawBody, sig, webhookSecret);
    } catch (err) {
      res.status(400).json({ error: `Webhook signature error: ${(err as Error).message}` });
      return;
    }

    try {
      await handleStripeEvent(event);
    } catch (err) {
      req.log?.error({ err }, "Stripe webhook handler error");
    }

    res.json({ received: true });
  }
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function handleStripeEvent(event: any) {
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const sub = event.data.object;
      const userId = sub.metadata?.userId ? Number(sub.metadata.userId) : null;
      const plan   = (sub.metadata?.plan as "pro" | "team") ?? "pro";
      const status = sub.status as string;
      const periodEnd   = sub.current_period_end   ?? sub.items?.data?.[0]?.current_period_end   ?? 0;
      const periodStart = sub.current_period_start ?? sub.items?.data?.[0]?.current_period_start ?? 0;

      if (userId) {
        await db
          .update(usersTable)
          .set({
            plan,
            planStatus: status,
            stripeSubscriptionId: sub.id,
            planExpiresAt: new Date(periodEnd * 1000),
          })
          .where(eq(usersTable.id, userId));

        await db
          .insert(subscriptionsTable)
          .values({
            userId,
            stripeSubscriptionId: sub.id,
            stripePriceId: sub.items?.data?.[0]?.price?.id ?? "",
            stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? "",
            plan,
            status,
            currentPeriodStart: new Date(periodStart * 1000),
            currentPeriodEnd:   new Date(periodEnd   * 1000),
            cancelAtPeriodEnd:  sub.cancel_at_period_end ?? false,
          })
          .onConflictDoUpdate({
            target: subscriptionsTable.stripeSubscriptionId,
            set: {
              status,
              currentPeriodStart: new Date(periodStart * 1000),
              currentPeriodEnd:   new Date(periodEnd   * 1000),
              cancelAtPeriodEnd:  sub.cancel_at_period_end ?? false,
            },
          });
      }
      break;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object;
      const userId = sub.metadata?.userId ? Number(sub.metadata.userId) : null;

      if (userId) {
        await db
          .update(usersTable)
          .set({ plan: "free", planStatus: "active", stripeSubscriptionId: null })
          .where(eq(usersTable.id, userId));

        await db
          .update(subscriptionsTable)
          .set({ status: "canceled" })
          .where(eq(subscriptionsTable.stripeSubscriptionId, sub.id as string));
      }
      break;
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object;
      const subId: string | null =
        typeof invoice.subscription === "string" ? invoice.subscription :
        typeof invoice.subscription_details?.metadata?.subscription === "string"
          ? invoice.subscription_details.metadata.subscription
          : null;
      if (subId) {
        await db
          .update(usersTable)
          .set({ planStatus: "past_due" })
          .where(eq(usersTable.stripeSubscriptionId, subId));
      }
      break;
    }
  }
}

// GET /billing/status — current subscription status
router.get("/billing/status", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;

  const [sub] = await db
    .select()
    .from(subscriptionsTable)
    .where(eq(subscriptionsTable.userId, user.id))
    .orderBy(subscriptionsTable.createdAt)
    .limit(1);

  res.json({
    plan: user.plan,
    planStatus: user.planStatus,
    planExpiresAt: user.planExpiresAt?.toISOString() ?? null,
    stripeCustomerId: user.stripeCustomerId ?? null,
    subscription: sub
      ? {
          id: sub.stripeSubscriptionId,
          status: sub.status,
          currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
          cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        }
      : null,
  });
});

export default router;
