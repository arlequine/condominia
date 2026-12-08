// Against the seed (supabase/seed.sql), with the scenarios of specs/consultas.md.
import assert from "node:assert/strict";
import { afterAll, test } from "vitest";
import { asUser, poolTransact } from "../../postgres/database.ts";
import { localPool } from "../../postgres/test-support.ts";
import { countAll, pageOfAccounts, pageOfActivity, pageOfSubdivisions, pageOfUnits } from "./dashboard-queries.ts";

const pool = localPool();
afterAll(() => pool.end());

async function as(email: string) {
  const { rows } = await pool.query("select id from auth.users where email = $1", [email]);
  return asUser(poolTransact(pool), rows[0].id);
}

const ADMIN = "admin@valle-real.example";
const first = { q: "", page: 1 };

test("Escenario 3: las cifras son las de cada persona", async () => {
  assert.deepEqual(await countAll(await as(ADMIN)), { subdivisions: 3, units: 95, activeAccounts: 5, invitations: 1 });
  const north = await countAll(await as("norte@valle-real.example"));
  assert.deepEqual([north.subdivisions, north.units], [2, 65]);
  assert.deepEqual(await countAll(await as("dan@valle-real.example")), { subdivisions: 0, units: 0, activeAccounts: 0, invitations: 0 });
});

test("Escenario 4: buscar no salta el aislamiento", async () => {
  const { rows, total } = await pageOfSubdivisions(await as(ADMIN), { q: "ROBLES", page: 1 });
  assert.equal(total, 1);
  assert.deepEqual(rows.map(({ id: _, ...rest }) => rest), [{ name: "Los Robles", section: "Norte", residential: "Valle Real", units: 41 }]);
});

test("Escenario 5: las cuentas sin secretos", async () => {
  const { rows, total } = await pageOfAccounts(await as(ADMIN), first);
  assert.equal(total, 8);
  assert.deepEqual(Object.keys(rows[0]!).sort(), ["email", "id", "role", "section", "status", "subdivision", "unit"]);
  const of = (email: string) => {
    const { id: _, ...rest } = rows.find((row) => row.email === email)!;
    return rest;
  };
  assert.deepEqual(of("ana@valle-real.example"), {
    email: "ana@valle-real.example", role: "resident", status: "active", unit: "1", subdivision: "Los Robles", section: "Norte",
  });
  assert.deepEqual(of("gus@valle-real.example"), {
    email: "gus@valle-real.example", role: "guard", status: "active", unit: null, subdivision: null, section: "Norte",
  });
});

test("Escenario 6: actividad reciente primero", async () => {
  const { rows } = await pageOfActivity(await as(ADMIN), first);
  assert.equal(rows[0]!.action, "ACCOUNT_INVITED");
  assert.equal(rows[0]!.subject, "eva@valle-real.example");
  const times = rows.map((row) => row.occurredAt.getTime());
  assert.deepEqual(times, times.toSorted((a, b) => b - a));
});

test("activity says how many units a batch had, and is searched by subdivision or email", async () => {
  const { rows } = await pageOfActivity(await as(ADMIN), { q: "lomas", page: 1 });
  assert.deepEqual(
    rows.map(({ action, subject, units }) => ({ action, subject, units })),
    [
      { action: "UNIT_BATCH_CREATED", subject: "Las Lomas", units: 24 },
      { action: "SUBDIVISION_CREATED", subject: "Las Lomas", units: null },
    ],
  );
  assert.equal((await pageOfActivity(await as(ADMIN), { q: "DAN@", page: 1 })).total, 3);
});

test("nobody but the admin gets accounts of others or activity, even if a page forgot to check", async () => {
  for (const email of ["gus@valle-real.example", "ana@valle-real.example"]) {
    assert.deepEqual((await pageOfAccounts(await as(email), first)).rows.map((row) => row.email), [email]);
    assert.equal((await pageOfActivity(await as(email), first)).total, 0);
  }
});

test("Escenario 7: páginas", async () => {
  const admin = await as(ADMIN);
  const start = await pageOfUnits(admin, first);
  assert.deepEqual([start.rows.length, start.total, start.page, start.pages], [20, 95, 1, 5]);
  const last = await pageOfUnits(admin, { q: "", page: 5 });
  assert.equal(last.rows.length, 15);
  assert.deepEqual(await pageOfUnits(admin, { q: "", page: 99 }), last);
});

test("the pages add up to every row, once", async () => {
  const admin = await as(ADMIN);
  const ids = new Set<string>();
  for (const page of [1, 2, 3, 4, 5]) for (const row of (await pageOfUnits(admin, { q: "", page })).rows) ids.add(row.id);
  assert.equal(ids.size, 95);
});

test("units are sorted as numbers, not as text, and keep how they were written", async () => {
  const { rows } = await pageOfUnits(await as(ADMIN), first);
  assert.deepEqual(rows.slice(0, 11).map((row) => row.label), ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11"]);
  const { rows: robles } = await pageOfUnits(await as("robles@valle-real.example"), first);
  assert.deepEqual(robles.slice(8, 11).map((row) => row.label), ["9", "10", "11"]);
});

test("Escenario 8: el texto buscado es literal", async () => {
  const admin = await as(ADMIN);
  assert.equal((await pageOfAccounts(admin, { q: "%", page: 1 })).total, 0);
  assert.equal((await pageOfAccounts(admin, { q: "_", page: 1 })).total, 0);
});

test("Escenario 9: sin filas", async () => {
  assert.deepEqual(await pageOfSubdivisions(await as(ADMIN), { q: "zzz", page: 3 }), { rows: [], total: 0, page: 1, pages: 1 });
});
