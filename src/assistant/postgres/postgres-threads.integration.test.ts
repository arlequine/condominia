// The conversations port against Postgres: RLS keeps each one to its owner (specs/asistente-reglamento.md B-15).
import { asUser } from "../../postgres/database.ts";
import type { UserId } from "../../catalog/types.ts";
import { seededDatabase } from "../../postgres/test-support.ts";
import { describeThreadsContract } from "../threads.contract.ts";
import { PostgresThreads } from "./postgres-threads.ts";

describeThreadsContract("Conversaciones · Postgres", async () => {
  const { client, transact } = await seededDatabase();
  const as = async (email: string) => {
    const { rows } = await client.query<{ id: UserId }>("select id from auth.users where email = $1", [email]);
    return new PostgresThreads(asUser(transact, rows[0]!.id));
  };
  return { ana: await as("ana@valle-real.example"), cira: await as("cira@lago-azul.example") };
});
