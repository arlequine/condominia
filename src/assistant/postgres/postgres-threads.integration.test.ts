// The conversations port against Postgres: RLS keeps each one to its owner, and the database counts the questions
// (specs/asistente-reglamento.md B-15 and B-22).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { afterAll, test } from "vitest";
import { asUser, poolTransact } from "../../postgres/database.ts";
import type { Transact } from "../../postgres/database.ts";
import type { UserId } from "../../catalog/types.ts";
import { localPool, seededDatabase, serverPool } from "../../postgres/test-support.ts";
import { MAX_QUESTIONS_PER_DAY } from "../limits.ts";
import { describeThreadsContract } from "../threads.contract.ts";
import { PostgresThreads } from "./postgres-threads.ts";

describeThreadsContract("Conversaciones · Postgres", async () => {
  const { client, transact } = await seededDatabase();
  const as = async (email: string) => {
    const { rows } = await client.query<{ id: UserId }>("select id from auth.users where email = $1", [email]);
    return new PostgresThreads(asUser(transact, rows[0]!.id));
  };
  return {
    ana: await as("ana@valle-real.example"),
    cira: await as("cira@lago-azul.example"),
    // The clock of Postgres cannot be moved: what was asked is moved back instead.
    minutesPass: async (minutes) =>
      void (await client.query("update public.assistant_questions set asked_at = asked_at - make_interval(mins => $1)", [minutes])),
  };
});

const [owner, server] = [localPool(), serverPool()];
afterAll(() => Promise.all([owner.end(), server.end()]));

test("Escenario 30: el límite con dos preguntas a la vez", async () => {
  // Apart from the seed, because this one is committed: each question comes through its own connection.
  const eva = randomUUID() as string as UserId;
  await owner.query("insert into auth.users (id, email) values ($1, $1::uuid::text)", [eva]);
  try {
    const threads = new PostgresThreads(asUser(poolTransact(server), eva));
    const id = await threads.start();
    await owner.query("insert into public.assistant_questions (asker_id) select $1 from generate_series(1, $2)", [eva, MAX_QUESTIONS_PER_DAY - 1]);
    // The first one has asked but is not committed yet when the second one arrives.
    const [asked, commit] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const slowly: Transact = (work) =>
      asUser(
        poolTransact(server),
        eva,
      )(async (db) => {
        const value = await work(db);
        asked.resolve();
        await commit.promise;
        return value;
      });
    const first = new PostgresThreads(slowly).ask(id);
    await asked.promise;
    const second = threads.ask(id);
    // Time enough to finish, if it did not wait for the first one.
    await Promise.race([second, new Promise((resolve) => setTimeout(resolve, 300))]);
    commit.resolve();
    assert.deepEqual(await Promise.all([first, second]), ["recorded", "QUESTION_LIMIT"]);
    // What is over 24 hours old is deleted, not only ignored.
    await owner.query("update public.assistant_questions set asked_at = asked_at - interval '24 hours' where asker_id = $1", [eva]);
    assert.equal(await threads.ask(id), "recorded");
    assert.equal((await owner.query("select from public.assistant_questions where asker_id = $1", [eva])).rowCount, 1);
  } finally {
    await owner.query("delete from auth.users where id = $1", [eva]);
  }
});
