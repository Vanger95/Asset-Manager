import { Router, type IRouter } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { eq, sql } from "drizzle-orm";
import { db, documentsTable, chunksTable, activityTable } from "@workspace/db";
import {
  GetDocumentParams,
  DeleteDocumentParams,
  ReindexDocumentParams,
} from "@workspace/api-zod";
import { indexDocument } from "../lib/rag";
import { parseFile } from "../lib/fileParser";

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

router.get("/documents", async (_req, res): Promise<void> => {
  const docs = await db
    .select()
    .from(documentsTable)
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
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    }))
  );
});

router.post(
  "/documents",
  upload.single("file"),
  async (req, res): Promise<void> => {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }

    const ext = path.extname(req.file.originalname).replace(".", "").toLowerCase();
    const [doc] = await db
      .insert(documentsTable)
      .values({
        name: req.file.originalname,
        fileType: ext,
        fileSize: req.file.size,
        filePath: req.file.path,
        status: "processing",
        chunkCount: 0,
      })
      .returning();

    await db.insert(activityTable).values({
      type: "upload",
      description: `Uploaded "${doc.name}"`,
      documentName: doc.name,
    });

    res.status(201).json({
      id: doc.id,
      name: doc.name,
      fileType: doc.fileType,
      fileSize: doc.fileSize,
      status: doc.status,
      chunkCount: doc.chunkCount,
      errorMessage: doc.errorMessage ?? null,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    });

    // Index in background
    setImmediate(async () => {
      try {
        const text = await parseFile(doc.filePath, doc.fileType);
        const count = await indexDocument(doc.id, text);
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

router.get("/documents/:id", async (req, res): Promise<void> => {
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
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  });
});

router.delete("/documents/:id", async (req, res): Promise<void> => {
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
    type: "delete",
    description: `Deleted "${doc.name}"`,
    documentName: doc.name,
  });

  res.sendStatus(204);
});

router.post("/documents/:id/reindex", async (req, res): Promise<void> => {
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
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  });

  setImmediate(async () => {
    try {
      const text = await parseFile(doc.filePath, doc.fileType);
      const count = await indexDocument(doc.id, text);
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
