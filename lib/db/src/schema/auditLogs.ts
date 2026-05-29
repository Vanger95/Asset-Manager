import { pgTable, text, serial, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const auditLogsTable = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"), // FK → users.id
  teamId: integer("team_id"), // FK → teams.id
  userEmail: text("user_email"),
  action: text("action").notNull(), // upload_document | delete_document | ask_question | login | team_invite | plan_upgrade | gdpr_export | gdpr_delete
  resourceType: text("resource_type"), // document | session | team | user | subscription
  resourceId: text("resource_id"),
  resourceName: text("resource_name"),
  metadata: jsonb("metadata"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAuditLogSchema = createInsertSchema(auditLogsTable).omit({ id: true, createdAt: true });
export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;
export type AuditLog = typeof auditLogsTable.$inferSelect;
