import { Request, Response, NextFunction } from "express";
import { getAuth } from "@clerk/express";
import { db, rrUsersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import type { RrUser } from "@workspace/db";

export const RR_PLAN_LIMITS = {
  free:   { analysesPerMonth: 20,   activeJobs: 3 },
  pro:    { analysesPerMonth: 500,  activeJobs: Infinity },
  agency: { analysesPerMonth: 5000, activeJobs: Infinity },
} as const;

export async function getOrCreateRrUser(clerkUserId: string, email = ""): Promise<RrUser> {
  const [existing] = await db
    .select()
    .from(rrUsersTable)
    .where(eq(rrUsersTable.clerkUserId, clerkUserId));
  if (existing) return existing;

  const [created] = await db
    .insert(rrUsersTable)
    .values({ clerkUserId, email })
    .returning();
  return created;
}

export async function checkRrAnalysisLimit(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const rrUser = await getOrCreateRrUser(userId);

  const now = new Date();
  const resetAt = new Date(rrUser.analysesResetAt);
  const needsReset =
    now.getMonth() !== resetAt.getMonth() ||
    now.getFullYear() !== resetAt.getFullYear();

  if (needsReset) {
    await db
      .update(rrUsersTable)
      .set({ analysesThisMonth: 0, analysesResetAt: now })
      .where(eq(rrUsersTable.clerkUserId, userId));
    rrUser.analysesThisMonth = 0;
  }

  const plan =
    (rrUser.plan as keyof typeof RR_PLAN_LIMITS) in RR_PLAN_LIMITS
      ? (rrUser.plan as keyof typeof RR_PLAN_LIMITS)
      : "free";
  const limit = RR_PLAN_LIMITS[plan].analysesPerMonth;

  if (rrUser.analysesThisMonth >= limit) {
    res.status(402).json({
      error: "Monthly CV analysis limit reached. Please upgrade your plan.",
      code: "USAGE_LIMIT_EXCEEDED",
      plan,
      limit,
      used: rrUser.analysesThisMonth,
    });
    return;
  }

  (req as any).rrUser = rrUser;
  next();
}

export async function incrementRrAnalysisCount(clerkUserId: string): Promise<void> {
  await db
    .update(rrUsersTable)
    .set({ analysesThisMonth: sql`${rrUsersTable.analysesThisMonth} + 1` })
    .where(eq(rrUsersTable.clerkUserId, clerkUserId));
}
