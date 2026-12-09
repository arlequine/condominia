// What dashboards and tables show (specs/consultas.md). No filters by scope on purpose: RLS decides what the
// current user gets, so `transact` must come from `asUser`.
import type { Transact } from "../../postgres/database.ts";
import type { ListParams } from "../list-params.ts";
import type { AccountRow, ActivityItem, Counts, Paged, SubdivisionRow, UnitRow } from "../types.ts";

const PAGE_SIZE = 20; // C-06

export async function countAll(transact: Transact): Promise<Counts> {
  return transact(async (db) => {
    const { rows } = await db.query(
      `select (select count(*)::int from public.subdivisions) as "subdivisions",
              (select count(*)::int from public.units) as "units",
              (select count(*)::int from public.accounts where status = 'active') as "activeAccounts",
              (select count(*)::int from public.accounts where status = 'invited') as "invitations"`,
    );
    return rows[0];
  });
}

/** A search that is literal: with LIKE, "%" would find everything (C-07). `column` never comes from the user. */
const contains = (column: string) => `position(lower($1) in lower(${column})) > 0`;

/** `sql` takes the search as $1; `order` must leave no ties, or a row could be on two pages. */
async function paged<T>(transact: Transact, { q, page }: ListParams, sql: string, order: string): Promise<Paged<T>> {
  return transact(async (db) => {
    const { rows: counted } = await db.query(`select count(*)::int as total from (${sql}) as t`, [q]);
    const total: number = counted[0].total;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const current = Math.min(page, pages);
    const { rows } = await db.query(`${sql} order by ${order} limit ${PAGE_SIZE} offset $2`, [q, (current - 1) * PAGE_SIZE]);
    return { rows, total, page: current, pages };
  });
}

export async function pageOfSubdivisions(transact: Transact, params: ListParams): Promise<Paged<SubdivisionRow>> {
  return paged(
    transact,
    params,
    `select d.id, d.name, s.name as section, r.name as residential,
            (select count(*)::int from public.units u where u.subdivision_id = d.id) as units
     from public.subdivisions d
     join public.sections s on s.id = d.section_id
     join public.residentials r on r.id = s.residential_id
     where ${contains("d.name")}`,
    "r.name, s.name, d.name, d.id",
  );
}

export async function pageOfUnits(transact: Transact, params: ListParams): Promise<Paged<UnitRow>> {
  return paged(
    transact,
    params,
    `select u.id, u.label, d.name as subdivision, s.name as section
     from public.units u
     join public.subdivisions d on d.id = u.subdivision_id
     join public.sections s on s.id = d.section_id
     where ${contains("u.label")}`,
    // Length first: "9" goes before "10".
    "s.name, d.name, d.id, length(u.normalized_label), u.normalized_label, u.id",
  );
}

export async function pageOfAccounts(transact: Transact, params: ListParams): Promise<Paged<AccountRow>> {
  return paged(
    transact,
    params,
    `select c.id, c.email, c.role, c.status, u.label as unit, d.name as subdivision, s.name as section
     from public.accounts c
     left join public.units u on u.id = c.unit_id
     left join public.subdivisions d on d.id = u.subdivision_id
     left join public.sections s on s.id = coalesce(c.section_id, d.section_id)
     where ${contains("c.email")}`,
    "c.email",
  );
}

export async function pageOfActivity(transact: Transact, params: ListParams): Promise<Paged<ActivityItem>> {
  return paged(
    transact,
    params,
    `select e.id, e.action, e.occurred_at as "occurredAt",
            coalesce(c.email, case when e.action like 'RULE%' then format('%s (%s)', coalesce(e.details ->> 'title', e.details ->> 'name'), d.name) else d.name end) as subject,
            jsonb_array_length(e.details -> 'labels') as units
     from public.audit_entries e
     left join public.subdivisions d on d.id = e.subdivision_id
     left join public.accounts c on c.id = e.account_id
     where ${contains("coalesce(c.email, d.name)")}`,
    "e.occurred_at desc, e.seq desc",
  );
}
