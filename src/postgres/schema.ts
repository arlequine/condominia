// The tables: Drizzle types the queries with them and generates their migrations (ADR-0024, ADR-0025). What is not here
// is written by hand in database/migrations/: roles, grants, policies, functions and triggers.
// schema.integration.test.ts fails if a column here is not the one in the database.
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgSchema,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";
import type { AccountAuditEntry, AccountStatus, Assignment } from "../accounts/types.ts";
import type { AuditEntry, AuditEntryId, ResidentialId, SectionId, SubdivisionId, UnitId, UserId } from "../catalog/types.ts";
import type { RuleArticle, RuleArticleId, RuleAuditEntry, RulebookId } from "../rules/types.ts";

const moment = (name: string) => timestamp(name, { withTimezone: true });

// ---------------------------------------------------------------- Sessions (ADR-0026)
// What better-auth keeps, with the columns it asks for. It says who a person is, never what they can do. The app reads
// it only through src/access/postgres/sessions.ts.

export const auth = pgSchema("auth");

export const users = auth.table("users", {
  id: uuid("id").$type<UserId>().primaryKey().defaultRandom(),
  email: text("email").notNull().unique("users_email_key"),
  emailVerified: boolean("email_verified").notNull().default(false),
  name: text("name").notNull().default(""), // better-auth requires it; CondominIA does not ask for it
  image: text("image"),
  createdAt: moment("created_at").notNull().defaultNow(),
  updatedAt: moment("updated_at").notNull().defaultNow(),
});

const userId = () =>
  uuid("user_id")
    .$type<UserId>()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const sessions = auth.table(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    token: text("token").notNull().unique("sessions_token_key"),
    expiresAt: moment("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: moment("created_at").notNull().defaultNow(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (table) => [index().on(table.userId)],
);

/** How each person proves who they are; for now, only a password. better-auth calls it "account", which here is another thing. */
export const credentials = auth.table(
  "credentials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    password: text("password"), // its hash
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: moment("access_token_expires_at"),
    refreshTokenExpiresAt: moment("refresh_token_expires_at"),
    scope: text("scope"),
    createdAt: moment("created_at").notNull().defaultNow(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (table) => [index().on(table.userId), unique("credentials_provider_id_account_id_key").on(table.providerId, table.accountId)],
);

export const verifications = auth.table(
  "verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: moment("expires_at").notNull(),
    createdAt: moment("created_at").notNull().defaultNow(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (table) => [index().on(table.identifier)],
);

/** Attempts to log in, by address. */
export const rateLimits = auth.table("rate_limits", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique("rate_limits_key_key"),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ---------------------------------------------------------------- Catalog (HU-01)
// Normalized forms are computed by the domain; the database only keeps them unique.

export const residentials = pgTable("residentials", {
  id: uuid("id").$type<ResidentialId>().primaryKey().defaultRandom(),
  name: text("name").notNull(),
});

export const sections = pgTable(
  "sections",
  {
    id: uuid("id").$type<SectionId>().primaryKey().defaultRandom(),
    residentialId: uuid("residential_id")
      .$type<ResidentialId>()
      .notNull()
      .references(() => residentials.id),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
  },
  (table) => [unique("sections_residential_id_normalized_name_key").on(table.residentialId, table.normalizedName)], // R-10
);

export const subdivisions = pgTable(
  "subdivisions",
  {
    id: uuid("id").$type<SubdivisionId>().primaryKey().defaultRandom(),
    sectionId: uuid("section_id")
      .$type<SectionId>()
      .notNull()
      .references(() => sections.id),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
  },
  (table) => [
    unique("subdivisions_section_id_normalized_name_key").on(table.sectionId, table.normalizedName), // R-08, R-12
    check("subdivisions_normalized_name_check", sql`char_length(${table.normalizedName}) between 1 and 80`),
  ],
);

export const units = pgTable(
  "units",
  {
    id: uuid("id").$type<UnitId>().primaryKey().defaultRandom(),
    subdivisionId: uuid("subdivision_id")
      .$type<SubdivisionId>()
      .notNull()
      .references(() => subdivisions.id),
    label: text("label").notNull(),
    normalizedLabel: text("normalized_label").notNull(),
  },
  (table) => [
    unique("units_subdivision_id_normalized_label_key").on(table.subdivisionId, table.normalizedLabel), // R-03, R-12
    check("units_normalized_label_check", sql`char_length(${table.normalizedLabel}) between 1 and 20`),
  ],
);

// ---------------------------------------------------------------- Accounts (HU-02)

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").$type<UserId>().primaryKey().defaultRandom(),
    email: text("email").notNull().unique("accounts_email_key"), // R-05, R-06, R-14
    role: text("role").$type<Assignment["role"]>().notNull(),
    unitId: uuid("unit_id")
      .$type<UnitId>()
      .references(() => units.id),
    sectionId: uuid("section_id")
      .$type<SectionId>()
      .references(() => sections.id),
    status: text("status").$type<AccountStatus>().notNull(),
    codeHash: text("code_hash"),
    codeExpiresAt: moment("code_expires_at"),
  },
  (table) => [
    index().on(table.unitId),
    index().on(table.sectionId),
    check("accounts_email_check", sql`char_length(${table.email}) between 1 and 254`),
    check("accounts_status_check", sql`${table.status} in ('invited', 'active', 'deactivated')`),
    // Exactly one assignment, the one its role asks for (R-01, R-02).
    check(
      "accounts_assignment",
      sql`case ${table.role}
        when 'resident' then ${table.unitId} is not null and ${table.sectionId} is null
        when 'guard' then ${table.sectionId} is not null and ${table.unitId} is null
        else false
      end`,
    ),
    // Only an invitation has an activation code, and always with its expiry (R-08 to R-10).
    check(
      "accounts_activation",
      sql`case ${table.status}
        when 'invited' then ${table.codeHash} is not null and ${table.codeExpiresAt} is not null
        else ${table.codeHash} is null and ${table.codeExpiresAt} is null
      end`,
    ),
  ],
);

/** Actor.scopes in the domain. Who assigns them is still open (P-07 and P-08 of HU-01). */
export const adminScopes = pgTable(
  "admin_scopes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    residentialId: uuid("residential_id")
      .$type<ResidentialId>()
      .references(() => residentials.id),
    sectionId: uuid("section_id")
      .$type<SectionId>()
      .references(() => sections.id),
    subdivisionId: uuid("subdivision_id")
      .$type<SubdivisionId>()
      .references(() => subdivisions.id),
  },
  (table) => [
    check("admin_scopes_one_target", sql`num_nonnulls(${table.residentialId}, ${table.sectionId}, ${table.subdivisionId}) = 1`),
    unique("admin_scopes_target_key").on(table.userId, table.residentialId, table.sectionId, table.subdivisionId).nullsNotDistinct(),
  ],
);

// ---------------------------------------------------------------- Audit (RNF-04)

export const auditEntries = pgTable(
  "audit_entries",
  {
    id: uuid("id").$type<AuditEntryId>().primaryKey().defaultRandom(),
    seq: bigint("seq", { mode: "number" }).notNull().generatedAlwaysAsIdentity().unique("audit_entries_seq_key"), // insertion order
    actorId: uuid("actor_id").$type<UserId>().notNull(), // no foreign key: the entry outlives the user
    occurredAt: moment("occurred_at").notNull(),
    action: text("action").$type<(AuditEntry | AccountAuditEntry | RuleAuditEntry)["action"]>().notNull(),
    sectionId: uuid("section_id")
      .$type<SectionId>()
      .references(() => sections.id),
    subdivisionId: uuid("subdivision_id")
      .$type<SubdivisionId>()
      .references(() => subdivisions.id),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}), // the rest of the entry: names, labels
    // Accounts too by id, and never by email (HU-02 R-13).
    accountId: uuid("account_id")
      .$type<UserId>()
      .references(() => accounts.id),
  },
  (table) => [
    index().on(table.sectionId),
    index().on(table.subdivisionId),
    index().on(table.accountId),
    check(
      "audit_entries_action_object",
      sql`case ${table.action}
        when 'SUBDIVISION_CREATED' then ${table.subdivisionId} is not null and ${table.sectionId} is not null
        when 'UNIT_BATCH_CREATED' then ${table.subdivisionId} is not null
        when 'RULEBOOK_CREATED' then ${table.subdivisionId} is not null
        when 'RULE_ARTICLE_PUBLISHED' then ${table.subdivisionId} is not null
        when 'RULE_ARTICLE_EDITED' then ${table.subdivisionId} is not null
        when 'RULE_ARTICLE_WITHDRAWN' then ${table.subdivisionId} is not null
        when 'ACCOUNT_INVITED' then ${table.accountId} is not null
        when 'ACCOUNT_ACTIVATED' then ${table.accountId} is not null
        when 'ACCOUNT_DEACTIVATED' then ${table.accountId} is not null
        else false
      end`,
    ),
  ],
);

// ---------------------------------------------------------------- Rules (HU-12)

export const rulebooks = pgTable(
  "rulebooks",
  {
    id: uuid("id").$type<RulebookId>().primaryKey().defaultRandom(),
    subdivisionId: uuid("subdivision_id")
      .$type<SubdivisionId>()
      .notNull()
      .references(() => subdivisions.id),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
  },
  (table) => [
    unique("rulebooks_subdivision_id_normalized_name_key").on(table.subdivisionId, table.normalizedName), // R-14
    unique("rulebooks_id_subdivision_id_key").on(table.id, table.subdivisionId), // for the foreign key of the articles
    check("rulebooks_name_check", sql`char_length(${table.name}) between 1 and 80`),
  ],
);

/** subdivision_id repeats the rulebook's so that RLS does not need a join. The foreign key keeps both equal. */
export const ruleArticles = pgTable(
  "rule_articles",
  {
    id: uuid("id").$type<RuleArticleId>().primaryKey().defaultRandom(),
    rulebookId: uuid("rulebook_id").$type<RulebookId>().notNull(),
    subdivisionId: uuid("subdivision_id").$type<SubdivisionId>().notNull(),
    title: text("title").notNull(),
    normalizedTitle: text("normalized_title").notNull(),
    body: text("body").notNull(),
    version: integer("version").notNull().default(1), // R-17
    status: text("status").$type<RuleArticle["status"]>().notNull().default("pending"), // R-04, R-18
  },
  (table) => [
    foreignKey({
      name: "rule_articles_rulebook_fk",
      columns: [table.rulebookId, table.subdivisionId],
      foreignColumns: [rulebooks.id, rulebooks.subdivisionId],
    }),
    unique("rule_articles_id_subdivision_id_key").on(table.id, table.subdivisionId), // for the foreign key of the chunks
    // A withdrawn article leaves its title free (R-01, R-18).
    uniqueIndex("rule_articles_title_key")
      .on(table.rulebookId, table.normalizedTitle)
      .where(sql`${table.status} <> 'withdrawn'`),
    check("rule_articles_title_check", sql`char_length(${table.title}) between 1 and 80`),
    check("rule_articles_body_check", sql`char_length(${table.body}) between 1 and 10000`),
    check("rule_articles_version_check", sql`${table.version} >= 1`),
    check("rule_articles_status_check", sql`${table.status} in ('pending', 'indexed', 'withdrawn')`),
  ],
);

/** The same here, so that RLS does not need a join on every search: a chunk cannot show up in a subdivision that is not its article's. */
export const ruleChunks = pgTable(
  "rule_chunks",
  {
    articleId: uuid("article_id").$type<RuleArticleId>().notNull(),
    subdivisionId: uuid("subdivision_id").$type<SubdivisionId>().notNull(),
    position: integer("position").notNull(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: 1024 }).notNull(), // ADR-0017
  },
  (table) => [
    primaryKey({ columns: [table.articleId, table.position] }), // R-05
    foreignKey({
      name: "rule_chunks_article_fk",
      columns: [table.articleId, table.subdivisionId],
      foreignColumns: [ruleArticles.id, ruleArticles.subdivisionId],
    }),
    // No vector index: an exact search is always right and fast enough for this many chunks.
    index().on(table.subdivisionId),
    check("rule_chunks_position_check", sql`${table.position} >= 0`),
    check("rule_chunks_content_check", sql`char_length(${table.content}) between 1 and 1000`), // R-06
  ],
);

// ---------------------------------------------------------------- Assistant (B-14, B-15, B-22)

/** Whose each conversation is. What was said is in the schema assistant_memory, which belongs to PostgresSaver. */
export const assistantThreads = pgTable(
  "assistant_threads",
  {
    id: uuid("id").primaryKey().defaultRandom(), // the thread_id of PostgresSaver
    ownerId: uuid("owner_id")
      .$type<UserId>()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: moment("created_at").notNull().defaultNow(),
    lastAskedAt: moment("last_asked_at").notNull().defaultNow(),
  },
  (table) => [
    // The last one of each person (the screen opens it) and the old ones (retention).
    index().on(table.ownerId, table.lastAskedAt.desc().nullsFirst()),
    index().on(table.lastAskedAt),
  ],
);

/** Who asked and when, only to limit how many questions each person makes: never what they asked (B-22). */
export const assistantQuestions = pgTable(
  "assistant_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    askerId: uuid("asker_id")
      .$type<UserId>()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    askedAt: moment("asked_at").notNull().defaultNow(),
  },
  (table) => [index().on(table.askerId, table.askedAt)],
);
