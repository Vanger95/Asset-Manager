import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, teamsTable, teamMembersTable, usersTable, auditLogsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { getLimits } from "../lib/plans";

const router: IRouter = Router();

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

// GET /teams — list teams the current user belongs to
router.get("/teams", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;

  const memberships = await db
    .select({
      team: teamsTable,
      role: teamMembersTable.role,
    })
    .from(teamMembersTable)
    .innerJoin(teamsTable, eq(teamMembersTable.teamId, teamsTable.id))
    .where(eq(teamMembersTable.userId, user.id));

  res.json(
    memberships.map(({ team, role }) => ({
      id: team.id,
      name: team.name,
      slug: team.slug,
      plan: team.plan,
      planStatus: team.planStatus,
      memberLimit: team.memberLimit,
      role,
      createdAt: team.createdAt.toISOString(),
    }))
  );
});

// POST /teams — create a new team
router.post("/teams", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;
  const { name } = req.body as { name: string };

  if (!name || name.trim().length < 2) {
    res.status(400).json({ error: "Team name must be at least 2 characters." });
    return;
  }

  // Only Pro/Team plan users can create teams
  const limits = getLimits(user.plan);
  if (!limits.teamWorkspaces) {
    res.status(402).json({
      error: "Team workspaces require the Team plan.",
      upgradeUrl: "/billing",
    });
    return;
  }

  const slug = slugify(name.trim());
  const existing = await db.select().from(teamsTable).where(eq(teamsTable.slug, slug)).limit(1);
  const finalSlug = existing.length > 0 ? `${slug}-${Date.now()}` : slug;

  const [team] = await db
    .insert(teamsTable)
    .values({ name: name.trim(), slug: finalSlug, ownerId: user.id })
    .returning();

  // Add owner as team member
  await db.insert(teamMembersTable).values({
    teamId: team.id,
    userId: user.id,
    role: "owner",
  });

  await db.insert(auditLogsTable).values({
    userId: user.id,
    teamId: team.id,
    userEmail: user.email,
    action: "team_created",
    resourceType: "team",
    resourceId: String(team.id),
    resourceName: team.name,
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"] ?? null,
  });

  res.status(201).json({
    id: team.id,
    name: team.name,
    slug: team.slug,
    plan: team.plan,
    role: "owner",
    createdAt: team.createdAt.toISOString(),
  });
});

// GET /teams/:id — team details + members
router.get("/teams/:id", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;
  const teamId = Number(req.params.id);

  // Check membership
  const [membership] = await db
    .select()
    .from(teamMembersTable)
    .where(and(eq(teamMembersTable.teamId, teamId), eq(teamMembersTable.userId, user.id)));

  if (!membership) {
    res.status(403).json({ error: "Not a member of this team." });
    return;
  }

  const [team] = await db.select().from(teamsTable).where(eq(teamsTable.id, teamId));
  if (!team) { res.status(404).json({ error: "Team not found." }); return; }

  const members = await db
    .select({
      id: teamMembersTable.id,
      userId: teamMembersTable.userId,
      role: teamMembersTable.role,
      invitedEmail: teamMembersTable.invitedEmail,
      joinedAt: teamMembersTable.joinedAt,
      name: usersTable.name,
      email: usersTable.email,
    })
    .from(teamMembersTable)
    .leftJoin(usersTable, eq(teamMembersTable.userId, usersTable.id))
    .where(eq(teamMembersTable.teamId, teamId));

  res.json({
    id: team.id,
    name: team.name,
    slug: team.slug,
    plan: team.plan,
    planStatus: team.planStatus,
    memberLimit: team.memberLimit,
    myRole: membership.role,
    members: members.map((m) => ({
      id: m.id,
      userId: m.userId,
      role: m.role,
      name: m.name ?? m.invitedEmail ?? "Unknown",
      email: m.email ?? m.invitedEmail ?? null,
      joinedAt: m.joinedAt.toISOString(),
    })),
    createdAt: team.createdAt.toISOString(),
  });
});

// POST /teams/:id/members — invite member by email
router.post("/teams/:id/members", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;
  const teamId = Number(req.params.id);
  const { email, role = "member" } = req.body as { email: string; role?: string };

  if (!email) { res.status(400).json({ error: "Email is required." }); return; }

  // Must be owner or admin
  const [membership] = await db
    .select()
    .from(teamMembersTable)
    .where(and(eq(teamMembersTable.teamId, teamId), eq(teamMembersTable.userId, user.id)));

  if (!membership || !["owner", "admin"].includes(membership.role)) {
    res.status(403).json({ error: "Only team owners and admins can invite members." });
    return;
  }

  const [team] = await db.select().from(teamsTable).where(eq(teamsTable.id, teamId));
  if (!team) { res.status(404).json({ error: "Team not found." }); return; }

  // Check member limit
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(teamMembersTable)
    .where(eq(teamMembersTable.teamId, teamId));

  if (count >= team.memberLimit) {
    res.status(402).json({ error: `Team member limit (${team.memberLimit}) reached.` });
    return;
  }

  // Look up invited user by email
  const [invitedUser] = await db.select().from(usersTable).where(eq(usersTable.email, email));

  if (!invitedUser) {
    // Store invite with email only (user will be linked on first login)
    await db.insert(teamMembersTable).values({
      teamId,
      userId: 0, // placeholder — will be updated on user sign-up
      role: role as "admin" | "member",
      invitedEmail: email,
    });
  } else {
    // Check not already a member
    const [exists] = await db
      .select()
      .from(teamMembersTable)
      .where(and(eq(teamMembersTable.teamId, teamId), eq(teamMembersTable.userId, invitedUser.id)));

    if (exists) {
      res.status(409).json({ error: "User is already a team member." });
      return;
    }

    await db.insert(teamMembersTable).values({
      teamId,
      userId: invitedUser.id,
      role: role as "admin" | "member",
      invitedEmail: email,
    });
  }

  await db.insert(auditLogsTable).values({
    userId: user.id,
    teamId,
    userEmail: user.email,
    action: "team_member_invited",
    resourceType: "team",
    resourceId: String(teamId),
    metadata: { invitedEmail: email, role },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"] ?? null,
  });

  res.status(201).json({ message: `Invitation sent to ${email}.` });
});

// DELETE /teams/:id/members/:memberId — remove member
router.delete("/teams/:id/members/:memberId", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;
  const teamId   = Number(req.params.id);
  const memberId = Number(req.params.memberId);

  const [membership] = await db
    .select()
    .from(teamMembersTable)
    .where(and(eq(teamMembersTable.teamId, teamId), eq(teamMembersTable.userId, user.id)));

  if (!membership || !["owner", "admin"].includes(membership.role)) {
    res.status(403).json({ error: "Insufficient permissions." });
    return;
  }

  await db.delete(teamMembersTable).where(
    and(eq(teamMembersTable.teamId, teamId), eq(teamMembersTable.id, memberId))
  );

  res.sendStatus(204);
});

// DELETE /teams/:id — delete team (owner only)
router.delete("/teams/:id", requireAuth, async (req, res): Promise<void> => {
  const user = req.currentUser!;
  const teamId = Number(req.params.id);

  const [membership] = await db
    .select()
    .from(teamMembersTable)
    .where(and(eq(teamMembersTable.teamId, teamId), eq(teamMembersTable.userId, user.id)));

  if (!membership || membership.role !== "owner") {
    res.status(403).json({ error: "Only the team owner can delete a team." });
    return;
  }

  await db.delete(teamMembersTable).where(eq(teamMembersTable.teamId, teamId));
  await db.delete(teamsTable).where(eq(teamsTable.id, teamId));

  res.sendStatus(204);
});

export default router;
