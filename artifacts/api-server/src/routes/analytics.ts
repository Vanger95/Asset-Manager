import { Router, type IRouter } from "express";
import { sql, desc } from "drizzle-orm";
import { db, documentsTable, chunksTable, messagesTable, activityTable, sessionsTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/analytics/stats", async (_req, res): Promise<void> => {
  const [docStats] = await db
    .select({
      totalDocuments: sql<number>`count(*)::int`,
      indexedDocuments: sql<number>`count(*) filter (where ${documentsTable.status} = 'indexed')::int`,
      processingDocuments: sql<number>`count(*) filter (where ${documentsTable.status} = 'processing')::int`,
      storageUsedBytes: sql<number>`coalesce(sum(${documentsTable.fileSize}), 0)::int`,
    })
    .from(documentsTable);

  const [chunkStats] = await db
    .select({ totalChunks: sql<number>`count(*)::int` })
    .from(chunksTable);

  const [queryStats] = await db
    .select({ totalQueries: sql<number>`count(*)::int` })
    .from(messagesTable)
    .where(sql`${messagesTable.role} = 'user'`);

  res.json({
    totalDocuments: docStats.totalDocuments ?? 0,
    indexedDocuments: docStats.indexedDocuments ?? 0,
    processingDocuments: docStats.processingDocuments ?? 0,
    storageUsedBytes: docStats.storageUsedBytes ?? 0,
    totalChunks: chunkStats.totalChunks ?? 0,
    totalQueries: queryStats.totalQueries ?? 0,
  });
});

router.get("/analytics/recent-activity", async (_req, res): Promise<void> => {
  const activity = await db
    .select()
    .from(activityTable)
    .orderBy(desc(activityTable.createdAt))
    .limit(20);

  res.json(
    activity.map((a) => ({
      id: a.id,
      type: a.type,
      description: a.description,
      documentName: a.documentName ?? null,
      createdAt: a.createdAt.toISOString(),
    }))
  );
});

router.get("/analytics/query-history", async (_req, res): Promise<void> => {
  const queries = await db
    .select({
      id: messagesTable.id,
      content: messagesTable.content,
      sessionId: messagesTable.sessionId,
      confidenceScore: messagesTable.confidenceScore,
      sources: messagesTable.sources,
      createdAt: messagesTable.createdAt,
    })
    .from(messagesTable)
    .where(sql`${messagesTable.role} = 'user'`)
    .orderBy(desc(messagesTable.createdAt))
    .limit(50);

  const sessionIds = [...new Set(queries.map((q) => q.sessionId))];
  const sessions =
    sessionIds.length > 0
      ? await db
          .select({ id: sessionsTable.id, title: sessionsTable.title })
          .from(sessionsTable)
          .where(sql`${sessionsTable.id} = ANY(ARRAY[${sql.join(sessionIds.map((id) => sql`${id}`), sql`, `)}])`)
      : [];

  const sessionMap = new Map(sessions.map((s) => [s.id, s.title]));

  const assistantMessages = await db
    .select({
      sessionId: messagesTable.sessionId,
      confidenceScore: messagesTable.confidenceScore,
      sources: messagesTable.sources,
      createdAt: messagesTable.createdAt,
    })
    .from(messagesTable)
    .where(sql`${messagesTable.role} = 'assistant'`)
    .orderBy(desc(messagesTable.createdAt))
    .limit(100);

  const assistantBySession = new Map<number, typeof assistantMessages[0]>();
  for (const m of assistantMessages) {
    if (!assistantBySession.has(m.sessionId)) {
      assistantBySession.set(m.sessionId, m);
    }
  }

  res.json(
    queries.map((q) => {
      const assistant = assistantBySession.get(q.sessionId);
      const sourcesArr = (assistant?.sources as any[]) ?? [];
      return {
        id: q.id,
        question: q.content,
        sessionTitle: sessionMap.get(q.sessionId) ?? "Unknown session",
        sourceCount: sourcesArr.length,
        confidenceScore: assistant?.confidenceScore ?? null,
        createdAt: q.createdAt.toISOString(),
      };
    })
  );
});

export default router;
