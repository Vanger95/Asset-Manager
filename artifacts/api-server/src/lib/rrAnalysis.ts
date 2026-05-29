import OpenAI from "openai";
import { logger } from "./logger";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export interface CvAnalysis {
  matchScore: number;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  matchedSkills: string[];
  missingSkills: string[];
  interviewQuestions: string[];
  recommendation: string;
}

export async function analyzeCv(cvText: string, jobTitle: string, jobDescription: string | null): Promise<CvAnalysis> {
  const jd = jobDescription?.trim() || `Role: ${jobTitle}`;

  const prompt = `You are an expert technical recruiter. Analyze the candidate's CV against the job description below.

JOB TITLE: ${jobTitle}
JOB DESCRIPTION:
${jd}

CANDIDATE CV:
${cvText.slice(0, 8000)}

Respond with a JSON object exactly matching this schema:
{
  "matchScore": <integer 0-100, overall fit>,
  "summary": "<2-3 sentence summary of the candidate>",
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "weaknesses": ["<weakness 1>", "<weakness 2>"],
  "matchedSkills": ["<skill the candidate has that matches>", ...],
  "missingSkills": ["<required skill the candidate lacks>", ...],
  "interviewQuestions": ["<question to explore a gap or probe deeper>", "<question 2>", "<question 3>"],
  "recommendation": "<one of: Strong Hire | Hire | Maybe | Pass | Strong Pass>"
}

Be specific, evidence-based, and concise. Return ONLY valid JSON.`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.3,
    response_format: { type: "json_object" },
  });

  const raw = response.choices[0]?.message?.content ?? "{}";

  try {
    const parsed = JSON.parse(raw) as CvAnalysis;
    return {
      matchScore: Math.min(100, Math.max(0, Math.round(parsed.matchScore ?? 0))),
      summary: parsed.summary ?? "",
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
      weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses : [],
      matchedSkills: Array.isArray(parsed.matchedSkills) ? parsed.matchedSkills : [],
      missingSkills: Array.isArray(parsed.missingSkills) ? parsed.missingSkills : [],
      interviewQuestions: Array.isArray(parsed.interviewQuestions) ? parsed.interviewQuestions : [],
      recommendation: parsed.recommendation ?? "Maybe",
    };
  } catch (err) {
    logger.error({ err, raw }, "Failed to parse CV analysis JSON");
    throw new Error("AI analysis returned invalid JSON");
  }
}
