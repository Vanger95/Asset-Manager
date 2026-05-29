import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db, rrCandidatesTable, rrJobsTable } from "@workspace/db";
import { eq, and, desc, isNotNull, gte, lt, sql } from "drizzle-orm";

const router = Router();

function requireClerkAuth(req: any, res: any, next: any) {
  const auth = getAuth(req);
  if (!auth.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

// GET /rr/dashboard
router.get("/rr/dashboard", requireClerkAuth, async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;

    const [jobs, candidates] = await Promise.all([
      db.select().from(rrJobsTable).where(eq(rrJobsTable.clerkUserId, userId)),
      db.select().from(rrCandidatesTable).where(eq(rrCandidatesTable.clerkUserId, userId)),
    ]);

    const analyzed = candidates.filter((c) => c.matchScore !== null);
    const avgMatchScore =
      analyzed.length > 0
        ? analyzed.reduce((sum, c) => sum + (c.matchScore ?? 0), 0) / analyzed.length
        : 0;

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const analysesThisMonth = candidates.filter(
      (c) => c.status === "analyzed" && c.createdAt >= startOfMonth
    ).length;

    // Aggregate top skills from matchedSkills
    const skillCounts = new Map<string, number>();
    for (const c of analyzed) {
      const skills = (c.matchedSkills as string[] | null) ?? [];
      for (const skill of skills) {
        skillCounts.set(skill, (skillCounts.get(skill) ?? 0) + 1);
      }
    }
    const topSkills = Array.from(skillCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([skill, count]) => ({ skill, count }));

    // Recent activity — last 10 candidates created
    const recentCandidates = candidates
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10);

    const recentActivity = recentCandidates.map((c) => ({
      id: c.id,
      type: c.status === "analyzed" ? "analyzed" : "uploaded",
      description: `${c.name} — ${c.status === "analyzed" ? `scored ${c.matchScore}` : "CV uploaded"}`,
      createdAt: c.createdAt.toISOString(),
    }));

    res.json({
      totalJobs: jobs.length,
      totalCandidates: candidates.length,
      totalAnalyses: analyzed.length,
      avgMatchScore: Math.round(avgMatchScore),
      analysesThisMonth,
      topSkills,
      recentActivity,
    });
  } catch (err) {
    req.log.error({ err }, "getRrDashboard failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /rr/analytics
router.get("/rr/analytics", requireClerkAuth, async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;

    const candidates = await db
      .select()
      .from(rrCandidatesTable)
      .where(and(eq(rrCandidatesTable.clerkUserId, userId), isNotNull(rrCandidatesTable.matchScore)));

    // Score distribution buckets
    const buckets = [
      { range: "0–24", min: 0, max: 25 },
      { range: "25–49", min: 25, max: 50 },
      { range: "50–74", min: 50, max: 75 },
      { range: "75–89", min: 75, max: 90 },
      { range: "90–100", min: 90, max: 101 },
    ];
    const scoreDistribution = buckets.map(({ range, min, max }) => {
      const inBucket = candidates.filter(
        (c) => (c.matchScore ?? 0) >= min && (c.matchScore ?? 0) < max
      );
      const avg =
        inBucket.length > 0
          ? inBucket.reduce((sum, c) => sum + (c.matchScore ?? 0), 0) / inBucket.length
          : null;
      return { range, count: inBucket.length, avgScore: avg !== null ? Math.round(avg) : null };
    });

    // Skill distribution
    const skillCounts = new Map<string, number>();
    for (const c of candidates) {
      const skills = (c.matchedSkills as string[] | null) ?? [];
      for (const skill of skills) {
        skillCounts.set(skill, (skillCounts.get(skill) ?? 0) + 1);
      }
    }
    const skillDistribution = Array.from(skillCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([skill, count]) => ({ skill, count }));

    // Monthly usage (last 6 months)
    const monthlyMap = new Map<string, number>();
    const hiringMap = new Map<string, number>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = d.toISOString().slice(0, 7); // YYYY-MM
      monthlyMap.set(key, 0);
      hiringMap.set(key, 0);
    }
    for (const c of candidates) {
      const key = c.createdAt.toISOString().slice(0, 7);
      if (monthlyMap.has(key)) monthlyMap.set(key, (monthlyMap.get(key) ?? 0) + 1);
      if (hiringMap.has(key) && (c.recommendation === "Strong Hire" || c.recommendation === "Hire")) {
        hiringMap.set(key, (hiringMap.get(key) ?? 0) + 1);
      }
    }

    const monthlyUsage = Array.from(monthlyMap.entries()).map(([month, count]) => ({ month, count }));
    const hiringTrend = Array.from(hiringMap.entries()).map(([month, count]) => ({ month, count }));

    res.json({ scoreDistribution, skillDistribution, hiringTrend, monthlyUsage });
  } catch (err) {
    req.log.error({ err }, "getRrAnalytics failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
