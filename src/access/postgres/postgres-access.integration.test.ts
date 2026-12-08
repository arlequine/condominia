// Against the seed (supabase/seed.sql): who each person is for the app, read as that person, under RLS.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { afterAll, test } from "vitest";
import type { UserId } from "../../catalog/types.ts";
import { asUser, poolTransact } from "../../postgres/database.ts";
import { localPool } from "../../postgres/test-support.ts";
import { findProfile } from "./postgres-access.ts";

const pool = localPool();
afterAll(() => pool.end());

async function profileOf(email: string) {
  const { rows } = await pool.query("select id from auth.users where email = $1", [email]);
  return findProfile(asUser(poolTransact(pool), rows[0].id));
}

async function idOf(table: "residentials" | "sections" | "subdivisions", condition: string): Promise<string> {
  const { rows } = await pool.query(`select t.id from public.${table} t where ${condition}`);
  assert.equal(rows.length, 1);
  return rows[0].id;
}

test("a resident and a guard have their account and no scopes", async () => {
  assert.deepEqual(await profileOf("ana@valle-real.example"), { account: { role: "resident", status: "active" }, scopes: [] });
  assert.deepEqual(await profileOf("gus@valle-real.example"), { account: { role: "guard", status: "active" }, scopes: [] });
});

test("a deactivated person can find out that they are, although RLS hides everything else", async () => {
  assert.deepEqual(await profileOf("dan@valle-real.example"), { account: { role: "resident", status: "deactivated" }, scopes: [] });
});

test("each admin has their own scope, of each kind", async () => {
  const valle = await idOf("residentials", "name = 'Valle Real'");
  const norte = await idOf("sections", `name = 'Norte' and residential_id = '${valle}'`);
  const robles = await idOf("subdivisions", `name = 'Los Robles' and section_id = '${norte}'`);
  assert.deepEqual(await profileOf("admin@valle-real.example"), { account: null, scopes: [{ kind: "residential", id: valle }] });
  assert.deepEqual(await profileOf("norte@valle-real.example"), { account: null, scopes: [{ kind: "section", id: norte }] });
  assert.deepEqual(await profileOf("robles@valle-real.example"), { account: null, scopes: [{ kind: "subdivision", id: robles }] });
});

test("a stranger has nothing", async () => {
  const stranger = randomUUID() as string as UserId;
  assert.deepEqual(await findProfile(asUser(poolTransact(pool), stranger)), { account: null, scopes: [] });
});
