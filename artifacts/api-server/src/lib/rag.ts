import OpenAI from "openai";
import { db, chunksTable, documentsTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { logger } from "./logger";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;
const TOP_K = 5;
const EMBEDDING_MODEL = "text-embedding-3-small";
const CHAT_MODEL = "gpt-4o-mini";

export function chunkText(text: string): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + CHUNK_SIZE, text.length);
    chunks.push(text.slice(start, end).trim());
    start += CHUNK_SIZE - CHUNK_OVERLAP;
    if (start >= text.length) break;
  }
  return chunks.filter((c) => c.length > 20);
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const response = await openai.embeddings.create({
    model: EMBEDDING_MODEL,
    input: text,
  });
  return response.data[0].embedding;
}

export async function indexDocument(
  documentId: number,
  text: string,
  pageNumbers?: number[]
): Promise<number> {
  const chunks = chunkText(text);
  logger.info({ documentId, chunkCount: chunks.length }, "Indexing document");

  await db.delete(chunksTable).where(eq(chunksTable.documentId, documentId));

  let indexed = 0;
  for (let i = 0; i < chunks.length; i++) {
    const embedding = await generateEmbedding(chunks[i]);
    await db.insert(chunksTable).values({
      documentId,
      chunkIndex: i,
      content: chunks[i],
      pageNumber: pageNumbers?.[i] ?? null,
      embeddingJson: JSON.stringify(embedding),
    });
    indexed++;
  }
  return indexed;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface RetrievedChunk {
  documentId: number;
  documentName: string;
  chunkText: string;
  relevanceScore: number;
  pageNumber: number | null;
}

export async function retrieveRelevantChunks(
  question: string,
  documentIds: number[]
): Promise<RetrievedChunk[]> {
  if (documentIds.length === 0) return [];

  const queryEmbedding = await generateEmbedding(question);

  const chunks = await db
    .select()
    .from(chunksTable)
    .where(inArray(chunksTable.documentId, documentIds));

  const docs = await db
    .select({ id: documentsTable.id, name: documentsTable.name })
    .from(documentsTable)
    .where(inArray(documentsTable.id, documentIds));

  const docMap = new Map(docs.map((d) => [d.id, d.name]));

  const scored = chunks
    .filter((c) => c.embeddingJson)
    .map((c) => {
      const embedding = JSON.parse(c.embeddingJson!) as number[];
      return {
        documentId: c.documentId,
        documentName: docMap.get(c.documentId) ?? "Unknown",
        chunkText: c.content,
        relevanceScore: cosineSimilarity(queryEmbedding, embedding),
        pageNumber: c.pageNumber,
      };
    })
    .sort((a, b) => b.relevanceScore - a.relevanceScore)
    .slice(0, TOP_K);

  return scored;
}

export async function* streamAnswer(
  question: string,
  chunks: RetrievedChunk[],
  history: Array<{ role: "user" | "assistant"; content: string }>
): AsyncGenerator<string> {
  const context = chunks
    .map(
      (c, i) =>
        `[Source ${i + 1}: ${c.documentName}${c.pageNumber ? ` p.${c.pageNumber}` : ""}]\n${c.chunkText}`
    )
    .join("\n\n---\n\n");

  const systemPrompt = `You are an expert AI document assistant. Answer questions based ONLY on the provided document context. 
If the answer cannot be found in the context, say so clearly. 
Always cite your sources by referencing [Source N] in your answer.
Be precise, professional, and concise.

Document context:
${context}`;

  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: systemPrompt },
    ...history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: question },
  ];

  const stream = await openai.chat.completions.create({
    model: CHAT_MODEL,
    messages,
    stream: true,
    max_tokens: 2048,
  });

  for await (const chunk of stream) {
    const content = chunk.choices[0]?.delta?.content;
    if (content) yield content;
  }
}

export function computeConfidence(chunks: RetrievedChunk[]): number {
  if (chunks.length === 0) return 0;
  const avg = chunks.reduce((s, c) => s + c.relevanceScore, 0) / chunks.length;
  return Math.min(Math.round(avg * 100) / 100, 1);
}
