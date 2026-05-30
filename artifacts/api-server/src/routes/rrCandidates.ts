import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { getAuth } from "@clerk/express";
import { db, rrCandidatesTable, rrJobsTable } from "@workspace/db";
import { eq, and, gte, desc, isNotNull } from "drizzle-orm";
import { parseFile } from "../lib/fileParser";
import { analyzeCv } from "../lib/rrAnalysis";
import { logger } from "../lib/logger";
import { checkRrAnalysisLimit, incrementRrAnalysisCount } from "../middlewares/rrUsageLimit";

const router = Router();

const uploadsDir = path.join(process.cwd(), "uploads", "rr");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if ([".pdf", ".docx", ".txt"].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, DOCX, and TXT files are supported"));
    }
  },
});

function requireClerkAuth(req: any, res: any, next: any) {
  const auth = getAuth(req);
  if (!auth.userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

async function runAnalysis(candidateId: number): Promise<void> {
  const [candidate] = await db
    .select()
    .from(rrCandidatesTable)
    .where(eq(rrCandidatesTable.id, candidateId));

  if (!candidate) return;

  const [job] = candidate.jobId
    ? await db.select().from(rrJobsTable).where(eq(rrJobsTable.id, candidate.jobId))
    : [];

  try {
    await db
      .update(rrCandidatesTable)
      .set({ status: "analyzing" })
      .where(eq(rrCandidatesTable.id, candidateId));

    const cvText = candidate.cvText ?? "";
    const analysis = await analyzeCv(cvText, job?.title ?? "Unknown Role", job?.description ?? null);

    await db
      .update(rrCandidatesTable)
      .set({
        status: "analyzed",
        matchScore: analysis.matchScore,
        summary: analysis.summary,
        strengths: analysis.strengths,
        weaknesses: analysis.weaknesses,
        matchedSkills: analysis.matchedSkills,
        missingSkills: analysis.missingSkills,
        interviewQuestions: analysis.interviewQuestions,
        recommendation: analysis.recommendation,
      })
      .where(eq(rrCandidatesTable.id, candidateId));
  } catch (err) {
    logger.error({ err, candidateId }, "CV analysis failed");
    await db
      .update(rrCandidatesTable)
      .set({ status: "failed" })
      .where(eq(rrCandidatesTable.id, candidateId));
  }
}

// GET /rr/candidates
router.get("/rr/candidates", requireClerkAuth, async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;
    const jobId = req.query.jobId ? Number(req.query.jobId) : undefined;
    const minScore = req.query.minScore ? Number(req.query.minScore) : undefined;

    let query = db
      .select({
        candidate: rrCandidatesTable,
        jobTitle: rrJobsTable.title,
      })
      .from(rrCandidatesTable)
      .leftJoin(rrJobsTable, eq(rrCandidatesTable.jobId, rrJobsTable.id))
      .where(eq(rrCandidatesTable.clerkUserId, userId))
      .$dynamic();

    const conditions = [eq(rrCandidatesTable.clerkUserId, userId)];
    if (jobId !== undefined) conditions.push(eq(rrCandidatesTable.jobId, jobId) as any);
    if (minScore !== undefined) conditions.push(gte(rrCandidatesTable.matchScore, minScore) as any);

    const rows = await db
      .select({ candidate: rrCandidatesTable, jobTitle: rrJobsTable.title })
      .from(rrCandidatesTable)
      .leftJoin(rrJobsTable, eq(rrCandidatesTable.jobId, rrJobsTable.id))
      .where(and(...conditions))
      .orderBy(desc(rrCandidatesTable.createdAt));

    res.json(
      rows.map(({ candidate: c, jobTitle }) => ({
        id: c.id,
        jobId: c.jobId,
        jobTitle: jobTitle ?? null,
        name: c.name,
        email: c.email,
        status: c.status,
        matchScore: c.matchScore,
        recommendation: c.recommendation,
        topSkills: (c.matchedSkills as string[] | null)?.slice(0, 5) ?? [],
        createdAt: c.createdAt.toISOString(),
      }))
    );
  } catch (err) {
    req.log.error({ err }, "listRrCandidates failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /rr/candidates (multipart/form-data with CV file)
router.post("/rr/candidates", requireClerkAuth, checkRrAnalysisLimit, upload.single("file"), async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;
    const { jobId, candidateName, candidateEmail } = req.body;

    if (!req.file) {
      res.status(400).json({ error: "CV file is required" });
      return;
    }
    if (!jobId) {
      res.status(400).json({ error: "jobId is required" });
      return;
    }

    const jid = Number(jobId);
    const [job] = await db
      .select()
      .from(rrJobsTable)
      .where(and(eq(rrJobsTable.id, jid), eq(rrJobsTable.clerkUserId, userId)));

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const fileExt = path.extname(req.file.originalname).toLowerCase().replace(".", "");
    let cvText = "";
    try {
      cvText = await parseFile(req.file.path, fileExt);
    } catch {
      cvText = "";
    }

    const name = candidateName?.trim() || req.file.originalname.replace(/\.[^.]+$/, "");

    const [candidate] = await db
      .insert(rrCandidatesTable)
      .values({
        jobId: jid,
        clerkUserId: userId,
        name,
        email: candidateEmail?.trim() || null,
        fileName: req.file.originalname,
        filePath: req.file.path,
        cvText,
        status: "pending",
      })
      .returning();

    // Track usage and trigger analysis in background
    setImmediate(() => {
      incrementRrAnalysisCount(userId).catch((err) =>
        logger.error({ err }, "incrementRrAnalysisCount failed")
      );
      runAnalysis(candidate.id).catch((err) =>
        logger.error({ err, candidateId: candidate.id }, "background analysis error")
      );
    });

    res.status(201).json({
      id: candidate.id,
      jobId: candidate.jobId,
      jobTitle: job.title,
      name: candidate.name,
      email: candidate.email,
      status: candidate.status,
      matchScore: candidate.matchScore,
      recommendation: candidate.recommendation,
      topSkills: [],
      createdAt: candidate.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "uploadRrCandidate failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /rr/candidates/:id
router.get("/rr/candidates/:id", requireClerkAuth, async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;
    const id = Number(req.params.id);

    const [row] = await db
      .select({ candidate: rrCandidatesTable, jobTitle: rrJobsTable.title })
      .from(rrCandidatesTable)
      .leftJoin(rrJobsTable, eq(rrCandidatesTable.jobId, rrJobsTable.id))
      .where(and(eq(rrCandidatesTable.id, id), eq(rrCandidatesTable.clerkUserId, userId)));

    if (!row) {
      res.status(404).json({ error: "Candidate not found" });
      return;
    }

    const c = row.candidate;
    res.json({
      id: c.id,
      jobId: c.jobId,
      jobTitle: row.jobTitle ?? null,
      name: c.name,
      email: c.email,
      status: c.status,
      matchScore: c.matchScore,
      summary: c.summary,
      strengths: c.strengths ?? [],
      weaknesses: c.weaknesses ?? [],
      matchedSkills: c.matchedSkills ?? [],
      missingSkills: c.missingSkills ?? [],
      interviewQuestions: c.interviewQuestions ?? [],
      recommendation: c.recommendation,
      cvText: c.cvText,
      createdAt: c.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "getRrCandidate failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /rr/candidates/:id
router.delete("/rr/candidates/:id", requireClerkAuth, async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;
    const id = Number(req.params.id);

    const [candidate] = await db
      .select()
      .from(rrCandidatesTable)
      .where(and(eq(rrCandidatesTable.id, id), eq(rrCandidatesTable.clerkUserId, userId)));

    if (!candidate) {
      res.status(404).json({ error: "Candidate not found" });
      return;
    }

    // Clean up file
    try {
      if (candidate.filePath && fs.existsSync(candidate.filePath)) {
        fs.unlinkSync(candidate.filePath);
      }
    } catch {}

    await db.delete(rrCandidatesTable).where(eq(rrCandidatesTable.id, id));

    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "deleteRrCandidate failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /rr/candidates/:id/reanalyze
router.post("/rr/candidates/:id/reanalyze", requireClerkAuth, async (req: any, res: any) => {
  try {
    const auth = getAuth(req);
    const userId = auth.userId!;
    const id = Number(req.params.id);

    const [candidate] = await db
      .select()
      .from(rrCandidatesTable)
      .where(and(eq(rrCandidatesTable.id, id), eq(rrCandidatesTable.clerkUserId, userId)));

    if (!candidate) {
      res.status(404).json({ error: "Candidate not found" });
      return;
    }

    await db
      .update(rrCandidatesTable)
      .set({ status: "pending" })
      .where(eq(rrCandidatesTable.id, id));

    setImmediate(() => {
      runAnalysis(id).catch((err) =>
        logger.error({ err, candidateId: id }, "reanalysis error")
      );
    });

    res.json({
      id: candidate.id,
      jobId: candidate.jobId,
      jobTitle: null,
      name: candidate.name,
      email: candidate.email,
      status: "pending",
      matchScore: candidate.matchScore,
      recommendation: candidate.recommendation,
      topSkills: (candidate.matchedSkills as string[] | null)?.slice(0, 5) ?? [],
      createdAt: candidate.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "reanalyzeRrCandidate failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
