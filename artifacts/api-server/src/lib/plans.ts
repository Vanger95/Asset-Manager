import { eq, sql } from "drizzle-orm";
import { db, documentsTable, usersTable } from "@workspace/db";

export type PlanName = "free" | "pro" | "team";

export interface PlanLimits {
  maxDocuments: number;
  maxStorageBytes: number;
  maxQueriesPerMonth: number;
  maxTeamMembers: number;
  encryptionAtRest: boolean;
  auditLogs: boolean;
  prioritySupport: boolean;
  teamWorkspaces: boolean;
}

export const PLANS: Record<PlanName, PlanLimits & { name: string; priceMonthly: number; priceId: string | null }> = {
  free: {
    name: "Free",
    priceMonthly: 0,
    priceId: null,
    maxDocuments: 5,
    maxStorageBytes: 50 * 1024 * 1024,      // 50 MB
    maxQueriesPerMonth: 100,
    maxTeamMembers: 1,
    encryptionAtRest: false,
    auditLogs: false,
    prioritySupport: false,
    teamWorkspaces: false,
  },
  pro: {
    name: "Pro",
    priceMonthly: 19,
    priceId: process.env.STRIPE_PRO_PRICE_ID ?? null,
    maxDocuments: 100,
    maxStorageBytes: 2 * 1024 * 1024 * 1024, // 2 GB
    maxQueriesPerMonth: 2000,
    maxTeamMembers: 1,
    encryptionAtRest: true,
    auditLogs: true,
    prioritySupport: true,
    teamWorkspaces: false,
  },
  team: {
    name: "Team",
    priceMonthly: 79,
    priceId: process.env.STRIPE_TEAM_PRICE_ID ?? null,
    maxDocuments: 500,
    maxStorageBytes: 20 * 1024 * 1024 * 1024, // 20 GB
    maxQueriesPerMonth: 10000,
    maxTeamMembers: 20,
    encryptionAtRest: true,
    auditLogs: true,
    prioritySupport: true,
    teamWorkspaces: true,
  },
};

export function getLimits(plan: string): PlanLimits {
  return PLANS[(plan as PlanName) in PLANS ? (plan as PlanName) : "free"];
}

/** Returns current document count + total storage for a user. */
export async function getUserUsage(userId: number) {
  const [stats] = await db
    .select({
      docCount: sql<number>`count(*)::int`,
      storageBytes: sql<number>`coalesce(sum(${documentsTable.fileSize}), 0)::bigint`,
    })
    .from(documentsTable)
    .where(eq(documentsTable.userId, userId));

  return {
    docCount: stats?.docCount ?? 0,
    storageBytes: Number(stats?.storageBytes ?? 0),
  };
}

/** Resets monthly query counter if calendar month has rolled over. */
export async function maybeResetMonthlyQueries(userId: number) {
  const [user] = await db
    .select({ queriesResetAt: usersTable.queriesResetAt })
    .from(usersTable)
    .where(eq(usersTable.id, userId));

  if (!user) return;

  const now = new Date();
  const reset = new Date(user.queriesResetAt);

  if (now.getFullYear() !== reset.getFullYear() || now.getMonth() !== reset.getMonth()) {
    await db
      .update(usersTable)
      .set({ queriesThisMonth: 0, queriesResetAt: now })
      .where(eq(usersTable.id, userId));
  }
}
