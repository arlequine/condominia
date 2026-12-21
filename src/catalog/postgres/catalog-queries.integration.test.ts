// Against the seed (supabase/seed.sql). The queries have no filter: RLS decides what each person gets.
import assert from "node:assert/strict";
import { afterAll, test } from "vitest";
import { asUser, poolTransact } from "../../postgres/database.ts";
import { localPool } from "../../postgres/test-support.ts";
import { listSections, listSubdivisions } from "./catalog-queries.ts";

const pool = localPool();
afterAll(() => pool.end());

async function as(email: string) {
  const { rows } = await pool.query("select id from auth.users where email = $1", [email]);
  return asUser(poolTransact(pool), rows[0].id);
}

const subdivisionsOf = async (email: string) => (await listSubdivisions(await as(email))).map((s) => `${s.residential} / ${s.section} / ${s.name}`);

test("each person gets the subdivisions they can see, sorted, with where they are", async () => {
  assert.deepEqual(await subdivisionsOf("admin@valle-real.example"), [
    "Valle Real / Norte / Las Lomas",
    "Valle Real / Norte / Los Robles",
    "Valle Real / Sur / Los Sauces",
  ]);
  assert.deepEqual(await subdivisionsOf("admin@lago-azul.example"), ["Lago Azul / Norte / Los Álamos", "Lago Azul / Norte / Los Robles"]);
  assert.deepEqual(await subdivisionsOf("ana@valle-real.example"), ["Valle Real / Norte / Los Robles"]);
  assert.deepEqual(await subdivisionsOf("cira@lago-azul.example"), ["Lago Azul / Norte / Los Robles"]);
  assert.deepEqual(await subdivisionsOf("dan@valle-real.example"), []);
});

test("sections come with their location, which is what the domain needs to check the scope", async () => {
  const { rows } = await pool.query(
    "select s.id, s.residential_id from public.sections s join public.residentials r on r.id = s.residential_id where r.name = 'Lago Azul'",
  );
  assert.deepEqual(await listSections(await as("admin@lago-azul.example")), [
    { sectionId: rows[0].id, residentialId: rows[0].residential_id, name: "Norte", residential: "Lago Azul" },
  ]);
});
