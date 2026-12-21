import { execFileSync } from "node:child_process";
import { sql } from "./local.ts";

const reset = () => execFileSync("pnpm", ["exec", "supabase", "db", "reset", "--local"], { stdio: ["ignore", "ignore", "inherit"] });

export default async function globalSetup() {
  try {
    await sql("select 1");
  } catch {
    throw new Error("No hay base de datos local. Arráncala con: pnpm exec supabase start");
  }
  reset();
  // The integration tests expect the exact seed.
  return reset;
}
