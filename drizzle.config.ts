// Migrations (ADR-0024). The ones that create tables are generated from schema.ts; roles, policies and functions are
// written by hand: `pnpm exec drizzle-kit generate --custom --name <what>`.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/postgres/schema.ts",
  out: "./database/migrations",
  // The owner of the tables, never the user the app connects with. By default, the local database.
  dbCredentials: { url: process.env["MIGRATIONS_DATABASE_URL"] ?? "postgresql://postgres:postgres@127.0.0.1:54330/condominia" },
});
