import { Request, Response, NextFunction } from "express";
import { eq, sql } from "drizzle-orm";
import { db, usersTable, documentsTable } from "@workspace/db";
import { getLimits, getUserUsage, maybeResetMonthlyQueries } from "../lib/plans";

/**
 * Blocks upload if the user has hit their plan's document or storage limit.
 * Must run AFTER `requireAuth`.
 */
export async function enforceDocumentLimit(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const user = req.currentUser;
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  const limits = getLimits(user.plan);
  const usage  = await getUserUsage(user.id);

  if (usage.docCount >= limits.maxDocuments) {
    res.status(402).json({
      error: "Document limit reached",
      code:  "LIMIT_DOCUMENTS",
      limit: limits.maxDocuments,
      current: usage.docCount,
      plan: user.plan,
      upgradeUrl: "/billing",
    });
    return;
  }

  const fileSize = req.file?.size ?? (Number(req.headers["content-length"]) || 0);
  if (usage.storageBytes + fileSize > limits.maxStorageBytes) {
    res.status(402).json({
      error: "Storage limit reached",
      code:  "LIMIT_STORAGE",
      limitBytes: limits.maxStorageBytes,
      currentBytes: usage.storageBytes,
      plan: user.plan,
      upgradeUrl: "/billing",
    });
    return;
  }

  next();
}

/**
 * Increments the user's monthly query counter; blocks if over the limit.
 * Must run AFTER `requireAuth`.
 */
export async function enforceQueryLimit(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const user = req.currentUser;
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  // Reset counter if calendar month changed
  await maybeResetMonthlyQueries(user.id);

  // Re-fetch updated counter
  const [fresh] = await db
    .select({ queriesThisMonth: usersTable.queriesThisMonth, plan: usersTable.plan })
    .from(usersTable)
    .where(eq(usersTable.id, user.id));

  if (!fresh) { next(); return; }

  const limits = getLimits(fresh.plan);

  if (fresh.queriesThisMonth >= limits.maxQueriesPerMonth) {
    res.status(402).json({
      error: "Monthly query limit reached",
      code:  "LIMIT_QUERIES",
      limit: limits.maxQueriesPerMonth,
      current: fresh.queriesThisMonth,
      plan: fresh.plan,
      upgradeUrl: "/billing",
    });
    return;
  }

  // Increment counter
  await db
    .update(usersTable)
    .set({ queriesThisMonth: sql`${usersTable.queriesThisMonth} + 1` })
    .where(eq(usersTable.id, user.id));

  next();
}
