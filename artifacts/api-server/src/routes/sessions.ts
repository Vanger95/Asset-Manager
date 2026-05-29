import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, sessionsTable, messagesTable, activityTable } from "@workspace/db";
import {
  CreateSessionBody,
  GetSessionParams,
  DeleteSessionParams,
  ListMessagesParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/sessions", async (_req, res): Promise<void> => {
  const sessions = await db
    .select()
    .from(sessionsTable)
    .orderBy(sessionsTable.updatedAt);
  res.json(
    sessions.map((s) => ({
      id: s.id,
      title: s.title,
      documentIds: s.documentIds ?? [],
      messageCount: s.messageCount,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }))
  );
});

router.post("/sessions", async (req, res): Promise<void> => {
  const parsed = CreateSessionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [session] = await db
    .insert(sessionsTable)
    .values({
      title: parsed.data.title,
      documentIds: parsed.data.documentIds,
      messageCount: 0,
    })
    .returning();
  res.status(201).json({
    id: session.id,
    title: session.title,
    documentIds: session.documentIds ?? [],
    messageCount: session.messageCount,
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
  });
});

router.get("/sessions/:id", async (req, res): Promise<void> => {
  const params = GetSessionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [session] = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.id, params.data.id));
  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }
  const msgs = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.sessionId, session.id))
    .orderBy(messagesTable.createdAt);

  res.json({
    id: session.id,
    title: session.title,
    documentIds: session.documentIds ?? [],
    messages: msgs.map((m) => ({
      id: m.id,
      sessionId: m.sessionId,
      role: m.role,
      content: m.content,
      sources: (m.sources as any[]) ?? [],
      confidenceScore: m.confidenceScore ?? null,
      createdAt: m.createdAt.toISOString(),
    })),
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
  });
});

router.delete("/sessions/:id", async (req, res): Promise<void> => {
  const params = DeleteSessionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [session] = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.id, params.data.id));
  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }
  await db.delete(messagesTable).where(eq(messagesTable.sessionId, session.id));
  await db.delete(sessionsTable).where(eq(sessionsTable.id, session.id));
  res.sendStatus(204);
});

router.get("/sessions/:id/messages", async (req, res): Promise<void> => {
  const params = ListMessagesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const msgs = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.sessionId, params.data.id))
    .orderBy(messagesTable.createdAt);
  res.json(
    msgs.map((m) => ({
      id: m.id,
      sessionId: m.sessionId,
      role: m.role,
      content: m.content,
      sources: (m.sources as any[]) ?? [],
      confidenceScore: m.confidenceScore ?? null,
      createdAt: m.createdAt.toISOString(),
    }))
  );
});

export default router;
