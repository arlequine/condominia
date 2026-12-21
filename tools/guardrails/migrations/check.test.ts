import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { checkMigrations, isMigration } from "./check.ts";

const added = (sql: string) => ({ path: "database/migrations/0009_x.sql", added: sql });
const reasons = (sql: string) => {
  const result = checkMigrations([added(sql)], "");
  return result.kind === "unsafe" ? result.problems.map((problem) => problem.reason) : result.kind;
};

test("only the SQL files of the folder are migrations", () => {
  expect(isMigration("database/migrations/0001_tables.sql")).toBe(true);
  for (const path of [
    "database/seed.sql",
    "database/migrations/meta/_journal.json",
    "x/database/migrations/0001.sql",
    "database/migrations/meta/0001.sql",
    "database/migrations/0001.sql.bak",
  ]) {
    expect(isMigration(path), path).toBe(false);
  }
});

describe("what loses data, or breaks the version still running", () => {
  test.each([
    ["DROP TABLE units;", "borra"],
    ["drop   schema\n private cascade;", "borra"],
    ["drop materialized  view x;", "borra"],
    ['ALTER TABLE "units" DROP COLUMN "label";', "borra"],
    ['alter table units drop "label";', "borra una columna"],
    ["alter table units add x text, drop label;", "borra una columna"],
    ["truncate units;", "vacía una tabla"],
    ["delete  from units;", "borra filas"],
    ["update public.units set label = 'x';", "cambia filas"],
    ['UPDATE ONLY "public"."units" AS u SET label = 1;', "cambia filas"],
    ["update units u set label = 'x';", "cambia filas"],
    ["alter table units rename column label to name;", "cambia un nombre"],
    ['ALTER TABLE "units" ALTER COLUMN "label" SET DATA TYPE integer;', "cambia el tipo de una columna"],
    ["alter table units alter label type integer;", "cambia el tipo de una columna"],
    ['ALTER TABLE "units" ALTER COLUMN "label" SET NOT NULL;', "obliga a que una columna tenga valor"],
    ["update units as u\n set label = 1;", "cambia filas"],
    ["delete/* x */from/* y */units;", "borra filas"],
    ["drop -- which\n table units;", "borra"],
    ["do $$ begin delete from units; end $$;", "borra filas"],
    ["DO $body$ begin truncate units; end $body$;", "vacía una tabla"],
  ])("%s", (sql, reason) => {
    expect(reasons(sql)).toEqual([reason]);
  });

  test("each problem is told", () => {
    expect(reasons("drop table a; truncate b;")).toEqual(["borra", "vacía una tabla"]);
  });
});

describe("what does not", () => {
  test.each([
    "create table x (id uuid primary key, label text not null);",
    "alter table units add column floor integer;",
    'ALTER TABLE "units" ADD CONSTRAINT "a" FOREIGN KEY ("b") REFERENCES "c"("id") ON DELETE cascade ON UPDATE no action;',
    "alter table units drop constraint units_check;",
    "alter table units alter column label drop not null, alter column label drop default;",
    "alter table units alter column seq drop identity, alter column total drop expression;",
    'drop policy "read" on units; drop function f(); drop trigger t on units; drop index i;',
    "revoke delete, truncate_all on units from app;",
    "create trigger t before update or delete on units for each row execute function f();",
    'create policy "change" on units for update to app using (true);',
    "grant insert, update (title), delete on units to app;",
    "create function f() returns text language sql as $$ select 'a'; $$; select 'drop table units';",
    "-- drop table units;\nselect 1;",
    "/* drop table units;\n truncate b; */ select 1;",
    "insert into notes (text) values ('drop table units'), ('it''s; truncate b');",
    "create function f() returns void language sql as $$ delete from units; $$;",
    "create function f() returns void language sql as $fn$ delete from units; $fn$; create function g() returns void language sql as $$ truncate b; $$;",
  ])("%s", (sql) => {
    expect(reasons(sql)).toBe("safe");
  });

  test("the first migrations of the project", () => {
    const folder = join(import.meta.dirname, "../../../database/migrations");
    const files = readdirSync(folder).filter((name) => name.endsWith(".sql"));
    expect(files.length).toBeGreaterThan(0);
    const changes = files.map((name) => added(readFileSync(join(folder, name), "utf8")));
    expect(checkMigrations(changes, "")).toEqual({ kind: "safe", count: files.length });
  });
});

test("a migration that already existed is not touched, whatever it says", () => {
  const path = "database/migrations/0001_tables.sql";
  expect(checkMigrations([{ path, added: null }], "")).toEqual({
    kind: "unsafe",
    problems: [{ path, reason: "ya existía: una migración aplicada no se edita ni se borra" }],
  });
});

test("a declared reason lets it through, and says it", () => {
  const drop = [added("drop table units;")];
  expect(checkMigrations(drop, "Hola\r\nMigración no aditiva: nadie la usa  \r\nAdiós")).toEqual({
    kind: "exempted",
    reason: "nadie la usa",
    problems: [{ path: "database/migrations/0009_x.sql", reason: "borra" }],
  });
  for (const body of ["Migración no aditiva:", "Migración no aditiva:   \nOtra línea", "No es una Migración no aditiva: x"]) {
    expect(checkMigrations(drop, body).kind, body).toBe("unsafe");
  }
});
