import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, onTestFinished, test } from "vitest";
import { asUser, poolTransact } from "./database.ts";
import type { UserId } from "../catalog/types.ts";
import { localPool } from "./test-support.ts";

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
        await db.query("insert into public.residentials (id, name) values ($1, 'Residencial')", [id]);
        throw new Error("boom");
      }),
      /boom/,
    );
    const { rows } = await pool.query("select 1 from public.residentials where id = $1", [id]);
    assert.deepEqual(rows, []);
  });

  test("a connection that dies halfway does not go back to the pool", async () => {
    const { pool, transact } = setUp();
    pool.on("error", () => {});
    await assert.rejects(transact((db) => db.query("select pg_terminate_backend(pg_backend_pid())")));
    assert.equal(pool.totalCount, 0);
    assert.equal(await transact(async () => "alive"), "alive");
  });
});

// Which rows each user sees is tested in supabase/tests/database/rls.test.sql. Here: that the app asks as that user.
describe("asUser", () => {
  const WHO = "select current_user as role, nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub' as \"userId\"";

  test("the work runs as the user, with a role that obeys RLS, and the connection goes back clean", async () => {
    const pool = localPool(1); // one connection: what one user leaves behind, the next one would inherit
    onTestFinished(() => pool.end());
    const userId = randomUUID() as string as UserId;

    const inside = await asUser(poolTransact(pool), userId)((db) => db.query(WHO));
    assert.deepEqual(inside.rows, [{ role: "condominia_app", userId }]);

    const after = await pool.query(WHO);
    assert.deepEqual(after.rows, [{ role: "postgres", userId: null }]);
  });

  test("simultaneous users on the same pool do not get mixed up", async () => {
    const pool = localPool(2);
    onTestFinished(() => pool.end());
    const users = Array.from({ length: 20 }, () => randomUUID() as string as UserId);
    const seen = await Promise.all(users.map((user) => asUser(poolTransact(pool), user)((db) => db.query(WHO))));
    assert.deepEqual(
      seen.map((result) => result.rows[0].userId),
      users,
    );
  });
});
