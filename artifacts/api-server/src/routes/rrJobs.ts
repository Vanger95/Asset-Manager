import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { getAuth } from "@clerk/express";
import { db, rrJobsTable, rrCandidatesTable } from "@workspace/db";
import { eq, and, desc, sql, avg } from "drizzle-orm";

const router = Router();

const uploadsDir = path.join(process.cwd(), "uploads", "rr");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 10 * 1024 * 1024 },
});

function requireClerkAuth(req: any, res: any, next: any) {
  const auth = getAuth(req);
  if (!auth.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

// GET /rr/jobs
router.get("/rr/jobs", requireClerkAuth, async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;

    const jobs = await db
      .select()
      .from(rrJobsTable)
      .where(eq(rrJobsTable.clerkUserId, userId))
      .orderBy(desc(rrJobsTable.createdAt));

    const jobsWithStats = await Promise.all(
      jobs.map(async (job) => {
        const candidates = await db
          .select()
          .from(rrCandidatesTable)
          .where(eq(rrCandidatesTable.jobId, job.id));

        const analyzed = candidates.filter((c) => c.matchScore !== null);
        const avgScore =
          analyzed.length > 0
            ? analyzed.reduce((sum, c) => sum + (c.matchScore ?? 0), 0) / analyzed.length
            : null;

        return {
          id: job.id,
          title: job.title,
          description: job.description,
          status: job.status,
          location: job.location,
          salaryRange: job.salaryRange,
          candidateCount: candidates.length,
          avgScore: avgScore !== null ? Math.round(avgScore) : null,
          createdAt: job.createdAt.toISOString(),
          updatedAt: job.updatedAt.toISOString(),
        };
      })
    );

    res.json(jobsWithStats);
  } catch (err) {
    req.log.error({ err }, "listRrJobs failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /rr/jobs (multipart/form-data)
router.post("/rr/jobs", requireClerkAuth, upload.none(), async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;
    const { title, description, location, salaryRange, status } = req.body;

    if (!title?.trim()) {
      res.status(400).json({ error: "Title is required" });
      return;
    }

    const [job] = await db
      .insert(rrJobsTable)
      .values({
        clerkUserId: userId,
        title: title.trim(),
        description: description?.trim() || null,
        location: location?.trim() || null,
        salaryRange: salaryRange?.trim() || null,
        status: status?.trim() || "active",
      })
      .returning();

    res.status(201).json({
      id: job.id,
      title: job.title,
      description: job.description,
      status: job.status,
      location: job.location,
      salaryRange: job.salaryRange,
      candidateCount: 0,
      avgScore: null,
      createdAt: job.createdAt.toISOString(),
      updatedAt: job.updatedAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "createRrJob failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /rr/jobs/:id
router.get("/rr/jobs/:id", requireClerkAuth, async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;
    const id = Number(req.params.id);

    const [job] = await db
      .select()
      .from(rrJobsTable)
      .where(and(eq(rrJobsTable.id, id), eq(rrJobsTable.clerkUserId, userId)));

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const candidates = await db
      .select()
      .from(rrCandidatesTable)
      .where(eq(rrCandidatesTable.jobId, id))
      .orderBy(desc(sql`COALESCE(${rrCandidatesTable.matchScore}, -1)`));

    const analyzed = candidates.filter((c) => c.matchScore !== null);
    const avgScore =
      analyzed.length > 0
        ? analyzed.reduce((sum, c) => sum + (c.matchScore ?? 0), 0) / analyzed.length
        : null;

    res.json({
      id: job.id,
      title: job.title,
      description: job.description,
      status: job.status,
      location: job.location,
      salaryRange: job.salaryRange,
      candidateCount: candidates.length,
      avgScore: avgScore !== null ? Math.round(avgScore) : null,
      candidates: candidates.map((c) => ({
        id: c.id,
        jobId: c.jobId,
        jobTitle: job.title,
        name: c.name,
        email: c.email,
        status: c.status,
        matchScore: c.matchScore,
        recommendation: c.recommendation,
        topSkills: (c.matchedSkills as string[] | null)?.slice(0, 5) ?? [],
        createdAt: c.createdAt.toISOString(),
      })),
      createdAt: job.createdAt.toISOString(),
      updatedAt: job.updatedAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "getRrJob failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /rr/jobs/:id
router.delete("/rr/jobs/:id", requireClerkAuth, async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;
    const id = Number(req.params.id);

    const [job] = await db
      .select()
      .from(rrJobsTable)
      .where(and(eq(rrJobsTable.id, id), eq(rrJobsTable.clerkUserId, userId)));

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    await db.delete(rrJobsTable).where(eq(rrJobsTable.id, id));

    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "deleteRrJob failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
