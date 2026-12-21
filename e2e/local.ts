// Fixed on purpose: these tests erase the database, so they must never reach another one. Same values for everyone
// (.env.example), and none is a secret.
import { Client } from "pg";

export const PORT = 3100; // 3000 is for whoever is developing.

/** The owner of the tables, not the user the app connects with. */
const OWNER_URL = "postgresql://postgres:postgres@127.0.0.1:54330/condominia";

export const LOCAL_ENV = {
  DATABASE_URL: "postgresql://condominia_server:condominia@127.0.0.1:54330/condominia",
  BETTER_AUTH_SECRET: "local-only-secret-not-for-any-deployment",
  BETTER_AUTH_URL: `http://localhost:${PORT}`,
  // Not a real provider: these tests never call a model, whatever .env.local says. The real one is measured in evals.
  ASSISTANT_MODEL: "e2e:no-model",
};

/** For what no screen can do yet, like deactivating an account. It bypasses RLS. */
export async function sql(query: string, values: unknown[] = []): Promise<void> {
  const client = new Client({ connectionString: OWNER_URL });
  await client.connect();
  try {
    await client.query(query, values);
  } finally {
    await client.end();
  }
}
