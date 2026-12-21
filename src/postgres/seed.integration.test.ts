// The seed (supabase/seed.sql) is written in SQL, so it skips the domain. This checks that its rows are ones
// the domain could have saved, and that it has the cases a data leak needs in order to be noticed.
import assert from "node:assert/strict";
import { afterAll, describe, test } from "vitest";
import { normalizeEmail } from "../accounts/email.ts";
import { displayText, hasOnlyAllowedCharacters, normalizeLabel, normalizeName } from "../catalog/normalize.ts";
import { cleanBody, cleanTitle } from "../rules/clean-text.ts";
import { localPool } from "./test-support.ts";

const pool = localPool();
afterAll(() => pool.end());

/** The rows of a query; it must return some, or every check on them would pass without checking anything. */
async function rowsOf(query: string) {
  const { rows } = await pool.query(query);
  assert.ok(rows.length > 0, `sin filas: ${query}. ¿Falta \`pnpm exec supabase db reset\`?`);
  return rows;
}

describe("seed · rows the domain could have saved", () => {
  test("names of sections and subdivisions are normalized as the domain does (HU-01 R-08, R-09)", async () => {
    for (const table of ["sections", "subdivisions"]) {
      for (const { name, normalized_name } of await rowsOf(`select * from public.${table}`)) {
        assert.equal(name, displayText(name));
        assert.equal(normalized_name, normalizeName(name));
        assert.ok(hasOnlyAllowedCharacters(normalized_name), name);
      }
    }
  });

  test("labels of units are normalized as the domain does (HU-01 R-02, R-04, R-09)", async () => {
    for (const { label, normalized_label } of await rowsOf("select * from public.units")) {
      assert.equal(label, displayText(label));
      assert.equal(normalized_label, normalizeLabel(label));
      assert.ok(hasOnlyAllowedCharacters(normalized_label), label);
    }
  });

  test("emails are normalized as the domain does (HU-02 R-05)", async () => {
    for (const { email } of await rowsOf("select email from public.accounts")) assert.equal(email, normalizeEmail(email));
  });

  test("rulebooks and articles are cleaned and normalized as the domain does, and have their audit entry (HU-12 R-01, R-03, R-14)", async () => {
    for (const { name, normalized_name } of await rowsOf("select * from public.rulebooks")) {
      assert.equal(name, cleanTitle(name));
      assert.equal(normalized_name, normalizeName(name));
    }
    for (const { title, normalized_title, body } of await rowsOf("select * from public.rule_articles")) {
      assert.equal(title, cleanTitle(title));
      assert.equal(normalized_title, normalizeName(title));
      assert.equal(body, cleanBody(body));
    }
    const saved = await rowsOf(`
      select subdivision_id, 'RULEBOOK_CREATED' as action, jsonb_build_object('name', name) as details from public.rulebooks
      union all select subdivision_id, 'RULE_ARTICLE_PUBLISHED', jsonb_build_object('title', title) from public.rule_articles order by 1, 2, 3`);
    const audited = await rowsOf("select subdivision_id, action, details from public.audit_entries where action like 'RULE%' order by 1, 2, 3");
    assert.deepEqual(audited, saved);
  });

  test("everything created has its audit entry (HU-01 R-16, HU-02 R-13)", async () => {
    const rows = await rowsOf(`
      select (select count(*)::int from public.audit_entries where action = 'SUBDIVISION_CREATED' and subdivision_id = d.id) as created,
             (select coalesce(sum(jsonb_array_length(details -> 'labels')), 0)::int from public.audit_entries where action = 'UNIT_BATCH_CREATED' and subdivision_id = d.id) as audited,
             (select count(*)::int from public.units where subdivision_id = d.id) as units
      from public.subdivisions d`);
    for (const row of rows) assert.deepEqual(row, { created: 1, audited: row.units, units: row.units });

    const actions = {
      invited: ["ACCOUNT_INVITED"],
      active: ["ACCOUNT_INVITED", "ACCOUNT_ACTIVATED"],
      deactivated: ["ACCOUNT_INVITED", "ACCOUNT_ACTIVATED", "ACCOUNT_DEACTIVATED"],
    };
    const accounts = await rowsOf(`
      select a.email, a.status, coalesce(array_agg(e.action order by e.seq) filter (where e.id is not null), '{}') as actions
      from public.accounts a left join public.audit_entries e on e.account_id = a.id group by a.id`);
    for (const { email, status, actions: audited } of accounts) {
      assert.deepEqual(audited, actions[status as keyof typeof actions], email);
    }
  });
});

describe("seed · cases that make a leak visible", () => {
  test("there are two residentials that share section, subdivision and unit names", async () => {
    const rows = await rowsOf(`
      select s.normalized_name, d.normalized_name, u.normalized_label
      from public.units u join public.subdivisions d on d.id = u.subdivision_id join public.sections s on s.id = d.section_id
      group by 1, 2, 3 having count(distinct s.residential_id) > 1`);
    assert.ok(rows.some((row) => row.normalized_label === "14"));
  });

  test("two residentials have the same article with different texts, and a subdivision repeats a title in two rulebooks (HU-12)", async () => {
    await rowsOf("select normalized_title from public.rule_articles group by 1 having count(distinct subdivision_id) > 1 and count(distinct body) > 1");
    await rowsOf("select 1 from public.rule_articles group by subdivision_id, normalized_title having count(distinct rulebook_id) > 1");
  });

  test("there is an admin for each kind of scope, and one for each residential", async () => {
    const [kinds] = await rowsOf(
      "select bool_or(residential_id is not null) as r, bool_or(section_id is not null) as s, bool_or(subdivision_id is not null) as d from public.admin_scopes",
    );
    assert.deepEqual(kinds, { r: true, s: true, d: true });
    const orphans = await pool.query(
      "select name from public.residentials where id not in (select residential_id from public.admin_scopes where residential_id is not null)",
    );
    assert.deepEqual(orphans.rows, []);
  });

  test("there are residents and guards, active and without access", async () => {
    const rows = await rowsOf("select distinct role, status from public.accounts order by 1, 2");
    assert.deepEqual(
      rows.map(({ role, status }) => `${role} ${status}`),
      ["guard active", "guard deactivated", "resident active", "resident deactivated", "resident invited"],
    );
  });

  test("whoever has activated their account can log in; an invited person cannot yet", async () => {
    const rows = await rowsOf(
      "select a.email, a.status, u.id is not null as login from public.accounts a left join auth.users u on u.id = a.id and u.email = a.email",
    );
    for (const { email, status, login } of rows) assert.equal(login, status !== "invited", email);
  });
});
