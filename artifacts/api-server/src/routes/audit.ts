import { Router, type IRouter } from "express";
import { eq, and, desc, sql } from "drizzle-orm";
import { db, auditLogsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { getLimits } from "../lib/plans";

const router: IRouter = Router();

// GET /audit-logs — paginated audit log for the current user
router.get("/audit-logs", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;
  const limits = getLimits(user.plan);

  if (!limits.auditLogs) {
    res.status(402).json({
      error: "Audit logs require the Pro or Team plan.",
      upgradeUrl: "/billing",
    });
    return;
  }

  const page     = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 50));
  const offset   = (page - 1) * pageSize;
  const action   = typeof req.query.action === "string" ? req.query.action : undefined;
  const teamId   = typeof req.query.teamId === "string" ? Number(req.query.teamId) : undefined;

  const conditions = [eq(auditLogsTable.userId, user.id)];
  if (action)  conditions.push(eq(auditLogsTable.action, action));
  if (teamId)  conditions.push(eq(auditLogsTable.teamId, teamId));

  const [logs, [{ total }]] = await Promise.all([
    db
      .select()
      .from(auditLogsTable)
      .where(and(...conditions))
      .orderBy(desc(auditLogsTable.createdAt))
      .limit(pageSize)
      .offset(offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(auditLogsTable)
      .where(and(...conditions)),
  ]);

  res.json({
    data: logs.map((l) => ({
      id: l.id,
      action: l.action,
      resourceType: l.resourceType,
      resourceId: l.resourceId,
      resourceName: l.resourceName,
      metadata: l.metadata,
      ipAddress: l.ipAddress,
      createdAt: l.createdAt.toISOString(),
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  });
});

// GET /audit-logs/actions — list distinct action types (for filter UI)
router.get("/audit-logs/actions", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;
  const limits = getLimits(user.plan);

  if (!limits.auditLogs) {
    res.json([]);
    return;
  }

  const actions = await db
    .selectDistinct({ action: auditLogsTable.action })
    .from(auditLogsTable)
    .where(eq(auditLogsTable.userId, user.id))
    .orderBy(auditLogsTable.action);

  res.json(actions.map((a) => a.action));
});

export default router;
