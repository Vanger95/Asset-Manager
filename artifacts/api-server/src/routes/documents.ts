import { Router, type IRouter } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { eq, sql, and } from "drizzle-orm";
import { db, documentsTable, chunksTable, activityTable, auditLogsTable } from "@workspace/db";
import {
  GetDocumentParams,
  DeleteDocumentParams,
  ReindexDocumentParams,
} from "@workspace/api-zod";
import { indexDocument } from "../lib/rag";
import { parseFile } from "../lib/fileParser";
import { optionalAuth } from "../middlewares/requireAuth";
import { enforceDocumentLimit } from "../middlewares/planEnforcement";
import { encryptFile, encryptionEnabled } from "../lib/encryption";
import { getLimits } from "../lib/plans";

const router: IRouter = Router();

const UPLOAD_DIR = path.join(process.cwd(), "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    cb(null, `${unique}-${file.originalname}`);
  },
});

const ALLOWED_TYPES = ["pdf", "csv", "txt", "docx", "xlsx"];

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).replace(".", "").toLowerCase();
    if (ALLOWED_TYPES.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${ext}`));
    }
  },
});

// GET /documents
router.get("/documents", optionalAuth, async (req, res): Promise<void> => {
  const userId = req.currentUser?.id;

  const docs = userId
    ? await db
        .select()
        .from(documentsTable)
        .where(eq(documentsTable.userId, userId))
        .orderBy(documentsTable.createdAt)
    : await db
        .select()
        .from(documentsTable)
        .where(sql`${documentsTable.userId} IS NULL`)
        .orderBy(documentsTable.createdAt);

  res.json(
    docs.map((d) => ({
      id: d.id,
      name: d.name,
      fileType: d.fileType,
      fileSize: d.fileSize,
      status: d.status,
      chunkCount: d.chunkCount,
      errorMessage: d.errorMessage ?? null,
      encrypted: !!d.encryptedIv,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    }))
  );
});

// POST /documents — upload + index (with plan enforcement if authenticated)
router.post(
  "/documents",
  optionalAuth,
  upload.single("file"),
  enforceDocumentLimit,
  async (req, res): Promise<void> => {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }

    const userId = req.currentUser?.id ?? null;
    const userPlan = req.currentUser?.plan ?? "free";
    const ext = path.extname(req.file.originalname).replace(".", "").toLowerCase();

    // Encrypt file if user's plan includes encryption at rest
    let encryptedIv: string | null = null;
    const planLimits = getLimits(userPlan);
    if (planLimits.encryptionAtRest && encryptionEnabled()) {
      try {
        encryptedIv = encryptFile(req.file.path);
      } catch (err) {
        req.log?.warn({ err }, "File encryption failed — storing unencrypted");
      }
    }

    const [doc] = await db
      .insert(documentsTable)
      .values({
        userId,
        name: req.file.originalname,
        fileType: ext,
        fileSize: req.file.size,
        filePath: req.file.path,
        status: "processing",
        chunkCount: 0,
        encryptedIv,
      })
      .returning();

    await db.insert(activityTable).values({
      userId,
      type: "upload",
      description: `Uploaded "${doc.name}"`,
      documentName: doc.name,
    });

    // Audit log
    if (userId) {
      await db.insert(auditLogsTable).values({
        userId,
        userEmail: req.currentUser?.email,
        action: "upload_document",
        resourceType: "document",
        resourceId: String(doc.id),
        resourceName: doc.name,
        metadata: { fileType: ext, fileSize: req.file.size, encrypted: !!encryptedIv },
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"] ?? null,
      });
    }

    res.status(201).json({
      id: doc.id,
      name: doc.name,
      fileType: doc.fileType,
      fileSize: doc.fileSize,
      status: doc.status,
      chunkCount: doc.chunkCount,
      errorMessage: doc.errorMessage ?? null,
      encrypted: !!doc.encryptedIv,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    });

    // Index in background (read unencrypted content first if encrypted)
    setImmediate(async () => {
      try {
        let filePath = doc.filePath;

        // If file is encrypted, decrypt to a temp path for parsing
        if (doc.encryptedIv) {
          const { decryptFile } = await import("../lib/encryption");
          const plainBuf = decryptFile(doc.filePath, doc.encryptedIv);
          const tmpPath = `${doc.filePath}.tmp`;
          fs.writeFileSync(tmpPath, plainBuf);
          filePath = tmpPath;
        }

        const text  = await parseFile(filePath, doc.fileType);
        const count = await indexDocument(doc.id, text);

        // Clean up temp file
        if (doc.encryptedIv && fs.existsSync(`${doc.filePath}.tmp`)) {
          fs.unlinkSync(`${doc.filePath}.tmp`);
        }

        await db
          .update(documentsTable)
          .set({ status: "indexed", chunkCount: count })
          .where(eq(documentsTable.id, doc.id));
      } catch (err) {
        await db
          .update(documentsTable)
          .set({ status: "failed", errorMessage: String(err) })
          .where(eq(documentsTable.id, doc.id));
      }
    });
  }
);

// GET /documents/:id
router.get("/documents/:id", optionalAuth, async (req, res): Promise<void> => {
  const params = GetDocumentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [doc] = await db
    .select()
    .from(documentsTable)
    .where(eq(documentsTable.id, params.data.id));

  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  res.json({
    id: doc.id,
    name: doc.name,
    fileType: doc.fileType,
    fileSize: doc.fileSize,
    status: doc.status,
    chunkCount: doc.chunkCount,
    errorMessage: doc.errorMessage ?? null,
    encrypted: !!doc.encryptedIv,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  });
});

// DELETE /documents/:id
router.delete("/documents/:id", optionalAuth, async (req, res): Promise<void> => {
  const params = DeleteDocumentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [doc] = await db
    .select()
    .from(documentsTable)
    .where(eq(documentsTable.id, params.data.id));

  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  await db.delete(chunksTable).where(eq(chunksTable.documentId, doc.id));
  await db.delete(documentsTable).where(eq(documentsTable.id, doc.id));

  try {
    if (fs.existsSync(doc.filePath)) fs.unlinkSync(doc.filePath);
  } catch {}

  await db.insert(activityTable).values({
    userId: req.currentUser?.id ?? null,
    type: "delete",
    description: `Deleted "${doc.name}"`,
    documentName: doc.name,
  });

  if (req.currentUser) {
    await db.insert(auditLogsTable).values({
      userId: req.currentUser.id,
      userEmail: req.currentUser.email,
      action: "delete_document",
      resourceType: "document",
      resourceId: String(doc.id),
      resourceName: doc.name,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"] ?? null,
    });
  }

  res.sendStatus(204);
});

// POST /documents/:id/reindex
router.post("/documents/:id/reindex", optionalAuth, async (req, res): Promise<void> => {
  const params = ReindexDocumentParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [doc] = await db
    .select()
    .from(documentsTable)
    .where(eq(documentsTable.id, params.data.id));

  if (!doc) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  await db
    .update(documentsTable)
    .set({ status: "processing", chunkCount: 0, errorMessage: null })
    .where(eq(documentsTable.id, doc.id));

  await db.insert(activityTable).values({
    userId: req.currentUser?.id ?? null,
    type: "reindex",
    description: `Re-indexed "${doc.name}"`,
    documentName: doc.name,
  });

  res.json({
    id: doc.id,
    name: doc.name,
    fileType: doc.fileType,
    fileSize: doc.fileSize,
    status: "processing",
    chunkCount: 0,
    errorMessage: null,
    encrypted: !!doc.encryptedIv,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  });

  setImmediate(async () => {
    try {
      let filePath = doc.filePath;
      if (doc.encryptedIv) {
        const { decryptFile } = await import("../lib/encryption");
        const plainBuf = decryptFile(doc.filePath, doc.encryptedIv);
        const tmpPath = `${doc.filePath}.tmp`;
        fs.writeFileSync(tmpPath, plainBuf);
        filePath = tmpPath;
      }

      const text  = await parseFile(filePath, doc.fileType);
      const count = await indexDocument(doc.id, text);

      if (doc.encryptedIv && fs.existsSync(`${doc.filePath}.tmp`)) {
        fs.unlinkSync(`${doc.filePath}.tmp`);
      }

      await db
        .update(documentsTable)
        .set({ status: "indexed", chunkCount: count })
        .where(eq(documentsTable.id, doc.id));
    } catch (err) {
      await db
        .update(documentsTable)
        .set({ status: "failed", errorMessage: String(err) })
        .where(eq(documentsTable.id, doc.id));
    }
  });
});

export default router;
