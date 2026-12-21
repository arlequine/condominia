import { execFileSync } from "node:child_process";
import { sql } from "./local.ts";

const reset = () => execFileSync("database/db.sh", ["reset"], { stdio: ["ignore", "ignore", "inherit"] });

export default async function globalSetup() {
  try {
    await sql("select 1");
  } catch {
    throw new Error("No hay base de datos local. Arráncala con: pnpm run db:start");
  }
  reset();
  // The integration tests expect the exact seed.
  return reset;
}
