import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, sessionsTable, messagesTable, activityTable } from "@workspace/db";
import { retrieveRelevantChunks, streamAnswer, computeConfidence } from "../lib/rag";
import { z } from "zod";

const router: IRouter = Router();

const AskBody = z.object({
  question: z.string().min(1),
});

router.post("/chat/sessions/:id/ask", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const sessionId = parseInt(rawId, 10);
  if (isNaN(sessionId)) {
    res.status(400).json({ error: "Invalid session id" });
    return;
  }

  const parsed = AskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [session] = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.id, sessionId));
  if (!session) {
    res.status(404).json({ error: "Session not found" });
    return;
  }

  const { question } = parsed.data;

  await db.insert(messagesTable).values({
    sessionId,
    role: "user",
    content: question,
    sources: [],
    confidenceScore: null,
  });

  const history = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.sessionId, sessionId))
    .orderBy(messagesTable.createdAt);

  const chatHistory = history
    .slice(-20)
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  const docIds = session.documentIds ?? [];
  const chunks = await retrieveRelevantChunks(question, docIds);
  const confidence = computeConfidence(chunks);

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  let fullContent = "";
  try {
    for await (const token of streamAnswer(question, chunks, chatHistory.slice(0, -1))) {
      fullContent += token;
      res.write(`data: ${JSON.stringify({ content: token })}\n\n`);
    }

    const sources = chunks.map((c) => ({
      documentId: c.documentId,
      documentName: c.documentName,
      chunkText: c.chunkText.slice(0, 300),
      relevanceScore: c.relevanceScore,
      pageNumber: c.pageNumber ?? null,
    }));

    const [savedMsg] = await db.insert(messagesTable).values({
      sessionId,
      role: "assistant",
      content: fullContent,
      sources: sources as any,
      confidenceScore: confidence,
    }).returning();

    await db
      .update(sessionsTable)
      .set({ messageCount: history.length + 2 })
      .where(eq(sessionsTable.id, sessionId));

    await db.insert(activityTable).values({
      type: "query",
      description: `Query in "${session.title}": "${question.slice(0, 80)}${question.length > 80 ? "..." : ""}"`,
      documentName: null,
    });

    res.write(
      `data: ${JSON.stringify({ done: true, sources, confidence })}\n\n`
    );
  } catch (err) {
    res.write(
      `data: ${JSON.stringify({ error: "Failed to generate response" })}\n\n`
    );
  }

  res.end();
});

export default router;
