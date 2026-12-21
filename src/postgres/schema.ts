// The tables as Drizzle sees them (ADR-0025). The database is created by supabase/migrations/, which also has what is not
// here: keys, checks, grants and policies. schema.integration.test.ts fails if a column here is not the one in the database.
import { bigint, integer, jsonb, pgTable, text, timestamp, uuid, vector } from "drizzle-orm/pg-core";
import type { AccountAuditEntry, AccountStatus, Assignment } from "../accounts/types.ts";
import type { AuditEntry, AuditEntryId, ResidentialId, SectionId, SubdivisionId, UnitId, UserId } from "../catalog/types.ts";
import type { RuleArticle, RuleArticleId, RuleAuditEntry, RulebookId } from "../rules/types.ts";

const moment = (name: string) => timestamp(name, { withTimezone: true });

export const residentials = pgTable("residentials", {
  id: uuid("id").$type<ResidentialId>().primaryKey().defaultRandom(),
  name: text("name").notNull(),
});

export const sections = pgTable("sections", {
  id: uuid("id").$type<SectionId>().primaryKey().defaultRandom(),
  residentialId: uuid("residential_id").$type<ResidentialId>().notNull(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull(),
});

export const subdivisions = pgTable("subdivisions", {
  id: uuid("id").$type<SubdivisionId>().primaryKey().defaultRandom(),
  sectionId: uuid("section_id").$type<SectionId>().notNull(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull(),
});

export const units = pgTable("units", {
  id: uuid("id").$type<UnitId>().primaryKey().defaultRandom(),
  subdivisionId: uuid("subdivision_id").$type<SubdivisionId>().notNull(),
  label: text("label").notNull(),
  normalizedLabel: text("normalized_label").notNull(),
});

export const accounts = pgTable("accounts", {
  id: uuid("id").$type<UserId>().primaryKey().defaultRandom(),
  email: text("email").notNull(),
  role: text("role").$type<Assignment["role"]>().notNull(),
  unitId: uuid("unit_id").$type<UnitId>(),
  sectionId: uuid("section_id").$type<SectionId>(),
  status: text("status").$type<AccountStatus>().notNull(),
  codeHash: text("code_hash"),
  codeExpiresAt: moment("code_expires_at"),
});

export const adminScopes = pgTable("admin_scopes", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").$type<UserId>().notNull(),
  residentialId: uuid("residential_id").$type<ResidentialId>(),
  sectionId: uuid("section_id").$type<SectionId>(),
  subdivisionId: uuid("subdivision_id").$type<SubdivisionId>(),
});

export const auditEntries = pgTable("audit_entries", {
  id: uuid("id").$type<AuditEntryId>().primaryKey().defaultRandom(),
  seq: bigint("seq", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
  actorId: uuid("actor_id").$type<UserId>().notNull(),
  occurredAt: moment("occurred_at").notNull(),
  action: text("action").$type<(AuditEntry | AccountAuditEntry | RuleAuditEntry)["action"]>().notNull(),
  sectionId: uuid("section_id").$type<SectionId>(),
  subdivisionId: uuid("subdivision_id").$type<SubdivisionId>(),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  accountId: uuid("account_id").$type<UserId>(),
});

export const rulebooks = pgTable("rulebooks", {
  id: uuid("id").$type<RulebookId>().primaryKey().defaultRandom(),
  subdivisionId: uuid("subdivision_id").$type<SubdivisionId>().notNull(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull(),
});

export const ruleArticles = pgTable("rule_articles", {
  id: uuid("id").$type<RuleArticleId>().primaryKey().defaultRandom(),
  rulebookId: uuid("rulebook_id").$type<RulebookId>().notNull(),
  subdivisionId: uuid("subdivision_id").$type<SubdivisionId>().notNull(),
  title: text("title").notNull(),
  normalizedTitle: text("normalized_title").notNull(),
  body: text("body").notNull(),
  version: integer("version").notNull().default(1),
  status: text("status").$type<RuleArticle["status"]>().notNull().default("pending"),
});

export const ruleChunks = pgTable("rule_chunks", {
  articleId: uuid("article_id").$type<RuleArticleId>().notNull(),
  subdivisionId: uuid("subdivision_id").$type<SubdivisionId>().notNull(),
  position: integer("position").notNull(),
  content: text("content").notNull(),
  embedding: vector("embedding", { dimensions: 1024 }).notNull(),
});

export const assistantThreads = pgTable("assistant_threads", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id").$type<UserId>().notNull(),
  createdAt: moment("created_at").notNull().defaultNow(),
  lastAskedAt: moment("last_asked_at").notNull().defaultNow(),
});
