import { pgTable, text, serial, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const rrJobsTable = pgTable("rr_jobs", {
  id: serial("id").primaryKey(),
  clerkUserId: text("clerk_user_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  status: text("status").notNull().default("active"),
  location: text("location"),
  salaryRange: text("salary_range"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const rrCandidatesTable = pgTable("rr_candidates", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").references(() => rrJobsTable.id, { onDelete: "cascade" }),
  clerkUserId: text("clerk_user_id").notNull(),
  name: text("name").notNull(),
  email: text("email"),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  cvText: text("cv_text"),
  status: text("status").notNull().default("pending"),
  matchScore: integer("match_score"),
  summary: text("summary"),
  strengths: jsonb("strengths").$type<string[]>().default([]),
  weaknesses: jsonb("weaknesses").$type<string[]>().default([]),
  matchedSkills: jsonb("matched_skills").$type<string[]>().default([]),
  missingSkills: jsonb("missing_skills").$type<string[]>().default([]),
  interviewQuestions: jsonb("interview_questions").$type<string[]>().default([]),
  recommendation: text("recommendation"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertRrJobSchema = createInsertSchema(rrJobsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertRrJob = z.infer<typeof insertRrJobSchema>;
export type RrJob = typeof rrJobsTable.$inferSelect;

export const insertRrCandidateSchema = createInsertSchema(rrCandidatesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertRrCandidate = z.infer<typeof insertRrCandidateSchema>;
export type RrCandidate = typeof rrCandidatesTable.$inferSelect;

export const rrUsersTable = pgTable("rr_users", {
  id: serial("id").primaryKey(),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  email: text("email").notNull().default(""),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  plan: text("plan").notNull().default("free"),
  planStatus: text("plan_status").notNull().default("active"),
  planExpiresAt: timestamp("plan_expires_at", { withTimezone: true }),
  analysesThisMonth: integer("analyses_this_month").notNull().default(0),
  analysesResetAt: timestamp("analyses_reset_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export type RrUser = typeof rrUsersTable.$inferSelect;
