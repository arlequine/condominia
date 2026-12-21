import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { inspect } from "node:util";
import { sql } from "drizzle-orm";
import { DatabaseError } from "pg";
import { describe, onTestFinished, test } from "vitest";
import { asUser, poolTransact } from "./database.ts";
import type { UserId } from "../catalog/types.ts";
import { localPool, serverPool } from "./test-support.ts";

describe("poolTransact", () => {
  function setUp() {
    const pool = localPool();
    onTestFinished(() => pool.end());
    return { pool, transact: poolTransact(pool) };
  }

  test("if the work fails, nothing is saved and the error is thrown", async () => {
    const { pool, transact } = setUp();
    const id = randomUUID();
    await assert.rejects(
      transact(async (db) => {
        await db.execute(sql`insert into public.residentials (id, name) values (${id}, 'Residencial')`);
        throw new Error("boom");
      }),
      /boom/,
    );
    const { rows } = await pool.query("select 1 from public.residentials where id = $1", [id]);
    assert.deepEqual(rows, []);
  });

  test("the error is what Postgres said, without the parameters of the query, which may be personal data (RNF-05)", async () => {
    const { transact } = setUp();
    const failure = await transact((db) => db.execute(sql`select ${"ana@valle-real.example"}::text, 1 / 0`)).catch((error: unknown) => error);
    assert.ok(failure instanceof DatabaseError);
    assert.equal(failure.message, "division by zero");
    assert.ok(!inspect(failure).includes("ana@"));
  });

  test("a connection that dies halfway does not go back to the pool", async () => {
    const { pool, transact } = setUp();
    pool.on("error", () => {});
    await assert.rejects(transact((db) => db.execute(sql`select pg_terminate_backend(pg_backend_pid())`)));
    assert.equal(pool.totalCount, 0);
    assert.equal(await transact(async () => "alive"), "alive");
  });
});

// Which rows each user sees is tested in database/tests/rls.test.sql. Here: that the app asks as that user.
describe("asUser", () => {
  const WHO = "select current_user as role, nullif(current_setting('app.user_id', true), '') as \"userId\"";

  test("the work runs as the user, with a role that obeys RLS, and the connection goes back clean", async () => {
    const pool = localPool(1); // one connection: what one user leaves behind, the next one would inherit
    onTestFinished(() => pool.end());
    const userId = randomUUID() as string as UserId;

    const inside = await asUser(poolTransact(pool), userId)((db) => db.execute(sql.raw(WHO)));
    assert.deepEqual(inside.rows, [{ role: "condominia_app", userId }]);

    const after = await pool.query(WHO);
    assert.deepEqual(after.rows, [{ role: "postgres", userId: null }]);
  });

  test("the connection of the server fails if it forgets to act for a user, instead of returning everything (ADR-0026)", async () => {
    const pool = serverPool();
    onTestFinished(() => pool.end());
    const transact = poolTransact(pool);
    const count = () => transact((db) => db.execute(sql`select count(*)::int as n from public.units`));
    await assert.rejects(count(), { code: "42501" });

    const { rows } = await transact((db) => db.execute<{ id: UserId }>(sql`select id from auth.users where email = 'admin@valle-real.example'`));
    const asAdmin = await asUser(transact, rows[0]!.id)((db) => db.execute(sql`select count(*)::int as n from public.units`));
    assert.deepEqual(asAdmin.rows, [{ n: 95 }]);
    await assert.rejects(count(), { code: "42501" }, "and it does not remember who it acted for");
  });

  test("simultaneous users on the same pool do not get mixed up", async () => {
    const pool = localPool(2);
    onTestFinished(() => pool.end());
    const users = Array.from({ length: 20 }, () => randomUUID() as string as UserId);
    const seen = await Promise.all(users.map((user) => asUser(poolTransact(pool), user)((db) => db.execute(sql.raw(WHO)))));
    assert.deepEqual(
      seen.map((result) => result.rows[0]!["userId"]),
      users,
    );
  });
});
