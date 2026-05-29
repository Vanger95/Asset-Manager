import { Request, Response, NextFunction } from "express";
import { getAuth } from "@clerk/express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import type { User } from "@workspace/db";

// Extend Express Request to carry our resolved user
declare global {
  namespace Express {
    interface Request {
      currentUser?: User;
    }
  }
}

/**
 * Resolves the Clerk JWT from the request and upserts a matching row in
 * `users`.  Attaches `req.currentUser` for downstream handlers.
 *
 * Responds with 401 if no valid Clerk session is present.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const auth = getAuth(req);

  if (!auth.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    let [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.clerkId, auth.userId));

    if (!user) {
      // First-time sign-in: create the user record
      const email = (auth as any).sessionClaims?.email as string ?? "";
      const name  = (auth as any).sessionClaims?.name  as string ?? "";

      [user] = await db
        .insert(usersTable)
        .values({ clerkId: auth.userId, email, name, plan: "free", planStatus: "active" })
        .returning();
    }

    req.currentUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Soft version: attaches `req.currentUser` if a valid Clerk session exists,
 * but does NOT block requests without one (for backward-compatible routes).
 */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const auth = getAuth(req);
  if (!auth.userId) return next();

  try {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.clerkId, auth.userId));

    if (user) req.currentUser = user;
  } catch {
    // Non-fatal
  }
  next();
}
