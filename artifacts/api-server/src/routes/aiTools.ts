import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { db, chunksTable, documentsTable } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import OpenAI from "openai";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const TOOL_PROMPTS: Record<string, string> = {
  summarise:
    "You are an expert document analyst. Summarise the provided document(s) clearly and concisely.\n\nFormat your response as:\n\n## Executive Summary\n(2-3 sentence overview)\n\n## Key Points\n- point 1\n- point 2\n...\n\n## Important Details\n(notable facts, figures, dates)\n\n## Conclusions\n(main takeaways or recommendations if applicable)",

  "key-points":
    "You are an expert document analyst. Extract all key points, facts, figures, and critical information from the provided document(s).\n\nFormat your response with clear categories, bullet lists, and any important numbers or dates. Be thorough and precise.",

  "find-risks":
    "You are a risk analysis expert. Carefully review the provided document(s) and identify all risks, concerns, and issues.\n\nFormat your response as:\n\n## Critical Risks\n(high severity items)\n\n## Moderate Risks\n(medium severity items)\n\n## Minor Concerns\n(low severity items)\n\n## Recommendations\n(practical steps to address each risk)",

  "extract-actions":
    "You are a project management expert. Extract all action items, tasks, commitments, and deadlines from the provided document(s).\n\nFor each action item provide:\n- What needs to be done\n- Who is responsible (if mentioned)\n- Deadline or timeframe (if mentioned)\n- Priority level\n\nFormat as a structured list.",

  "analyse-data":
    "You are a data analyst. Analyse the data in the provided document(s) and provide a complete analysis.\n\nFormat your response as:\n\n## Data Overview\n(what data is present, structure)\n\n## Key Statistics\n(important numbers, totals, averages)\n\n## Trends & Patterns\n(what the data shows over time or across categories)\n\n## Anomalies\n(anything unusual or noteworthy)\n\n## Business Insights\n(practical recommendations based on the data)",

  compare:
    "You are a document comparison expert. Compare the provided documents thoroughly.\n\nFormat your response as:\n\n## Document Summaries\n(brief overview of each document)\n\n## Key Similarities\n(what they agree on)\n\n## Key Differences\n(where they differ)\n\n## Conflicts or Contradictions\n(anything that conflicts between documents)\n\n## Summary\n(overall assessment and recommendation)",

  "generate-report":
    "You are a senior business analyst and professional report writer. Generate a comprehensive, professional business report based on the provided document(s).\n\nFormat your response as:\n\n# Report Title\n\n## Executive Summary\n\n## Background & Context\n\n## Key Findings\n\n## Analysis\n\n## Conclusions\n\n## Recommendations\n\nWrite in a professional, clear business style.",
};

const bodySchema = z.object({
  tool: z.enum([
    "summarise",
    "key-points",
    "find-risks",
    "extract-actions",
    "analyse-data",
    "compare",
    "generate-report",
  ]),
  documentIds: z.array(z.number().int().positive()).min(1).max(5),
  customPrompt: z.string().max(500).optional(),
});

router.post("/ai/tools", requireAuth, async (req, res, next) => {
  try {
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
      return;
    }

    const { tool, documentIds, customPrompt } = parsed.data;
    const userId = req.currentUser!.id;

    const docs = await db
      .select({ id: documentsTable.id, name: documentsTable.name, status: documentsTable.status })
      .from(documentsTable)
      .where(and(inArray(documentsTable.id, documentIds), eq(documentsTable.userId, userId)));

    if (docs.length === 0) {
      res.status(404).json({ error: "No documents found" });
      return;
    }

    const notIndexed = docs.filter((d) => d.status !== "indexed");
    if (notIndexed.length > 0) {
      res
        .status(400)
        .json({ error: `Documents not yet indexed: ${notIndexed.map((d) => d.name).join(", ")}` });
      return;
    }

    const MAX_CHARS_PER_DOC = 12000;
    const contextParts: string[] = [];

    for (const doc of docs) {
      const chunks = await db
        .select({ content: chunksTable.content, chunkIndex: chunksTable.chunkIndex })
        .from(chunksTable)
        .where(eq(chunksTable.documentId, doc.id))
        .orderBy(chunksTable.chunkIndex)
        .limit(60);

      let text = chunks.map((c) => c.content).join("\n\n");
      if (text.length > MAX_CHARS_PER_DOC) {
        text = text.slice(0, MAX_CHARS_PER_DOC) + "\n\n[... content truncated for length ...]";
      }

      contextParts.push(`=== DOCUMENT: ${doc.name} ===\n${text}`);
    }

    const context = contextParts.join("\n\n---\n\n");
    const userMessage = customPrompt ? `${customPrompt}\n\n${context}` : context;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: TOOL_PROMPTS[tool] },
        { role: "user", content: userMessage },
      ],
      max_tokens: 2000,
      temperature: 0.3,
    });

    const result = completion.choices[0]?.message?.content ?? "No result generated.";

    res.json({ result, tool, documentNames: docs.map((d) => d.name) });
  } catch (err) {
    next(err);
  }
});

export default router;
