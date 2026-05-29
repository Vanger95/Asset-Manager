import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, usersTable, documentsTable, sessionsTable, messagesTable, activityTable, auditLogsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { getLimits, getUserUsage, PLANS } from "../lib/plans";

const router: IRouter = Router();

// GET /users/me — profile + plan + usage
router.get("/users/me", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;
  const usage = await getUserUsage(user.id);
  const limits = getLimits(user.plan);

  res.json({
    id: user.id,
    clerkId: user.clerkId,
    email: user.email,
    name: user.name,
    plan: user.plan,
    planStatus: user.planStatus,
    planExpiresAt: user.planExpiresAt?.toISOString() ?? null,
    queriesThisMonth: user.queriesThisMonth,
    createdAt: user.createdAt.toISOString(),
    usage: {
      documents: usage.docCount,
      storageBytes: usage.storageBytes,
    },
    limits: {
      maxDocuments: limits.maxDocuments,
      maxStorageBytes: limits.maxStorageBytes,
      maxQueriesPerMonth: limits.maxQueriesPerMonth,
      maxTeamMembers: limits.maxTeamMembers,
      encryptionAtRest: limits.encryptionAtRest,
      auditLogs: limits.auditLogs,
      teamWorkspaces: limits.teamWorkspaces,
    },
  });
});

// PUT /users/me — update profile
router.put("/users/me", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;
  const { name, email } = req.body as { name?: string; email?: string };

  const [updated] = await db
    .update(usersTable)
    .set({
      ...(name  !== undefined && { name  }),
      ...(email !== undefined && { email }),
    })
    .where(eq(usersTable.id, user.id))
    .returning();

  await db.insert(auditLogsTable).values({
    userId: user.id,
    userEmail: user.email,
    action: "update_profile",
    resourceType: "user",
    resourceId: String(user.id),
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"] ?? null,
  });

  res.json({ id: updated.id, name: updated.name, email: updated.email });
});

// GET /users/me/export — GDPR data export
router.get("/users/me/export", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;

  const [docs, sessions, messages, activity, logs] = await Promise.all([
    db.select().from(documentsTable).where(eq(documentsTable.userId, user.id)),
    db.select().from(sessionsTable).where(eq(sessionsTable.userId, user.id)),
    db.select().from(messagesTable).where(
      sql`${messagesTable.sessionId} IN (SELECT id FROM sessions WHERE user_id = ${user.id})`
    ),
    db.select().from(activityTable).where(eq(activityTable.userId, user.id)),
    db.select().from(auditLogsTable).where(eq(auditLogsTable.userId, user.id)),
  ]);

  await db.insert(auditLogsTable).values({
    userId: user.id,
    userEmail: user.email,
    action: "gdpr_export",
    resourceType: "user",
    resourceId: String(user.id),
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"] ?? null,
  });

  res.setHeader("Content-Disposition", `attachment; filename="docassist-export-${user.id}.json"`);
  res.setHeader("Content-Type", "application/json");
  res.json({
    exportedAt: new Date().toISOString(),
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      plan: user.plan,
      createdAt: user.createdAt,
    },
    documents: docs,
    sessions,
    messages,
    activity,
    auditLogs: logs,
  });
});

// DELETE /users/me — GDPR account deletion request
router.delete("/users/me", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;

  await db.insert(auditLogsTable).values({
    userId: user.id,
    userEmail: user.email,
    action: "gdpr_delete_request",
    resourceType: "user",
    resourceId: String(user.id),
    metadata: { requestedAt: new Date().toISOString() },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"] ?? null,
  });

  // Mark for deletion (hard delete in a background job / manual review)
  await db
    .update(usersTable)
    .set({ gdprDeleteRequestedAt: new Date() })
    .where(eq(usersTable.id, user.id));

  res.json({
    message: "Your account deletion request has been received. All data will be permanently removed within 30 days.",
    requestedAt: new Date().toISOString(),
  });
});

// GET /plans — list all available plans (public)
router.get("/plans", async (_req, res): Promise<void> => {
  res.json(
    Object.entries(PLANS).map(([key, p]) => ({
      id: key,
      name: p.name,
      priceMonthly: p.priceMonthly,
      limits: {
        maxDocuments: p.maxDocuments,
        maxStorageBytes: p.maxStorageBytes,
        maxQueriesPerMonth: p.maxQueriesPerMonth,
        maxTeamMembers: p.maxTeamMembers,
        encryptionAtRest: p.encryptionAtRest,
        auditLogs: p.auditLogs,
        prioritySupport: p.prioritySupport,
        teamWorkspaces: p.teamWorkspaces,
      },
    }))
  );
});

export default router;
