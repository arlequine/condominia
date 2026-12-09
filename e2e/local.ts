// Fixed on purpose: these tests erase the database, so they must never reach another one. Same values for everyone
// (.env.example), and none is a secret.
import { Client } from "pg";

export const LOCAL_ENV = {
  DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  SUPABASE_URL: "http://127.0.0.1:54321",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH",
  // Not a real provider: these tests never call a model, whatever .env.local says. The real one is measured in evals.
  ASSISTANT_MODEL: "e2e:no-model",
};

/** For what no screen can do yet, like deactivating an account. It bypasses RLS. */
export async function sql(query: string, values: unknown[] = []): Promise<void> {
  const client = new Client({ connectionString: LOCAL_ENV.DATABASE_URL });
  await client.connect();
  try {
    await client.query(query, values);
  } finally {
    await client.end();
  }
}
