import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, onTestFinished, test } from "vitest";
import { poolTransact } from "./database.ts";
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
