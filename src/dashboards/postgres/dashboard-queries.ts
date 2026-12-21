// What dashboards and tables show (specs/consultas.md). No filters by scope on purpose: RLS decides what the
// current user gets, so `transact` must come from `asUser`.
import { desc, eq, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";
import type { PgSelect } from "drizzle-orm/pg-core";
import type { Database, Transact } from "../../postgres/database.ts";
import { accounts, auditEntries, residentials, sections, subdivisions, units } from "../../postgres/schema.ts";
import type { ListParams } from "../list-params.ts";
import type { AccountRow, ActivityItem, Counts, Paged, SubdivisionRow, UnitRow } from "../types.ts";

const PAGE_SIZE = 20; // C-06

export async function countAll(transact: Transact): Promise<Counts> {
  return transact(async (db) => {
    // One query, not four: each one is a trip to the database.
    const { rows } = await db.execute<{ [K in keyof Counts]: Counts[K] }>(
      sql`select (select count(*)::int from ${subdivisions}) as "subdivisions",
                 (select count(*)::int from ${units}) as "units",
                 (select count(*)::int from ${accounts} where ${accounts.status} = 'active') as "activeAccounts",
                 (select count(*)::int from ${accounts} where ${accounts.status} = 'invited') as "invitations"`,
    );
    return rows[0]!;
  });
}

/** A search that is literal: with LIKE, "%" would find everything (C-07). */
const contains = (text: SQLWrapper, q: string): SQL => sql`position(lower(${q}) in lower(${text})) > 0`;

/** `order` must leave no ties, or a row could be on two pages. */
async function paged<Query extends PgSelect>(
  transact: Transact,
  { page }: ListParams,
  query: (db: Database) => Query,
  order: (SQL | SQLWrapper)[],
): Promise<Paged<Query["_"]["result"][number]>> {
  return transact(async (db) => {
    const total = await db.$count(sql`(${query(db)}) as t`);
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const current = Math.min(page, pages);
    const rows = await query(db)
      .orderBy(...order.map((by) => sql`${by}`))
      .limit(PAGE_SIZE)
      .offset((current - 1) * PAGE_SIZE);
    return { rows, total, page: current, pages };
  });
}

export async function pageOfSubdivisions(transact: Transact, params: ListParams): Promise<Paged<SubdivisionRow>> {
  return paged(
    transact,
    params,
    (db) =>
      db
        .select({
          id: subdivisions.id,
          name: subdivisions.name,
          section: sections.name,
          residential: residentials.name,
          units: sql<number>`(select count(*)::int from ${units} where ${units.subdivisionId} = ${subdivisions.id})`,
        })
        .from(subdivisions)
        .innerJoin(sections, eq(sections.id, subdivisions.sectionId))
        .innerJoin(residentials, eq(residentials.id, sections.residentialId))
        .where(contains(subdivisions.name, params.q))
        .$dynamic(),
    [residentials.name, sections.name, subdivisions.name, subdivisions.id],
  );
}

export async function pageOfUnits(transact: Transact, params: ListParams): Promise<Paged<UnitRow>> {
  return paged(
    transact,
    params,
    (db) =>
      db
        .select({ id: units.id, label: units.label, subdivision: subdivisions.name, section: sections.name })
        .from(units)
        .innerJoin(subdivisions, eq(subdivisions.id, units.subdivisionId))
        .innerJoin(sections, eq(sections.id, subdivisions.sectionId))
        .where(contains(units.label, params.q))
        .$dynamic(),
    // Length first: "9" goes before "10".
    [sections.name, subdivisions.name, subdivisions.id, sql`length(${units.normalizedLabel})`, units.normalizedLabel, units.id],
  );
}

export async function pageOfAccounts(transact: Transact, params: ListParams): Promise<Paged<AccountRow>> {
  return paged(
    transact,
    params,
    (db) =>
      db
        .select({
          id: accounts.id,
          email: accounts.email,
          role: accounts.role,
          status: accounts.status,
          unit: units.label,
          subdivision: subdivisions.name,
          // An account always has a section, its own or that of its unit: the join never leaves it empty.
          section: sql<string>`${sections.name}`,
        })
        .from(accounts)
        .leftJoin(units, eq(units.id, accounts.unitId))
        .leftJoin(subdivisions, eq(subdivisions.id, units.subdivisionId))
        .leftJoin(sections, sql`${sections.id} = coalesce(${accounts.sectionId}, ${subdivisions.sectionId})`)
        .where(contains(accounts.email, params.q))
        .$dynamic(),
    [accounts.email],
  );
}

export async function pageOfActivity(transact: Transact, params: ListParams): Promise<Paged<ActivityItem>> {
  const { action, details } = auditEntries;
  const rule = sql`format('%s (%s)', coalesce(${details} ->> 'title', ${details} ->> 'name'), ${subdivisions.name})`;
  return paged(
    transact,
    params,
    (db) =>
      db
        .select({
          id: auditEntries.id,
          action,
          occurredAt: auditEntries.occurredAt,
          subject: sql<string>`coalesce(${accounts.email}, case when ${action} like 'RULE%' then ${rule} else ${subdivisions.name} end)`,
          units: sql<number | null>`jsonb_array_length(${details} -> 'labels')`,
        })
        .from(auditEntries)
        .leftJoin(subdivisions, eq(subdivisions.id, auditEntries.subdivisionId))
        .leftJoin(accounts, eq(accounts.id, auditEntries.accountId))
        .where(contains(sql`coalesce(${accounts.email}, ${subdivisions.name})`, params.q))
        .$dynamic(),
    [desc(auditEntries.occurredAt), desc(auditEntries.seq)],
  );
}
