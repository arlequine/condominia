// src/postgres/schema.ts against the database that the migrations create. The queries are typed with it: if it lies, they
// compile and fail, or read null where the types say there is a value.
import assert from "node:assert/strict";
import { getTableColumns, getTableName, is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { afterAll, test } from "vitest";
import * as schema from "./schema.ts";
import { localPool } from "./test-support.ts";

const pool = localPool();
afterAll(() => pool.end());

const tables = Object.values(schema).filter((value) => is(value, PgTable));

test("every table and column is the one in the database: name, type and whether it can be null", async () => {
  const { rows } = await pool.query(
    `select n.nspname || '.' || c.relname || '.' || a.attname as name, format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as "notNull"
     from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('public', 'auth') and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
     order by 1`,
  );
  const declared = tables.flatMap((table) =>
    Object.values(getTableColumns(table)).map((column) => ({
      name: `${getTableConfig(table).schema ?? "public"}.${getTableName(table)}.${column.name}`,
      type: column.getSQLType(),
      notNull: column.notNull,
    })),
  );
  const byName = (a: { name: string }, b: { name: string }) => (a.name < b.name ? -1 : 1);
  assert.ok(declared.length > 0);
  assert.deepEqual(declared.toSorted(byName), rows.toSorted(byName));
});

test("and so is every constraint and index, by name: the adapters tell a duplicate by the name of its constraint", async () => {
  const { rows } = await pool.query(
    `select conname as name from pg_constraint where connamespace in ('public'::regnamespace, 'auth'::regnamespace) and contype in ('u', 'c', 'f')
     union all
     select i.relname from pg_index x join pg_class i on i.oid = x.indexrelid
     where i.relnamespace in ('public'::regnamespace, 'auth'::regnamespace) and not exists (select from pg_constraint where conindid = x.indexrelid and contype in ('u', 'p'))`,
  );
  const declared = tables.flatMap((table) => {
    const { foreignKeys, uniqueConstraints, checks, indexes, columns } = getTableConfig(table);
    return [
      ...foreignKeys.map((key) => key.getName()),
      ...uniqueConstraints.map((constraint) => constraint.name),
      ...columns.filter((column) => column.isUnique).map((column) => column.uniqueName),
      ...checks.map((constraint) => constraint.name),
      // Without a name of its own, drizzle-kit writes the one of its columns.
      ...indexes.map(
        ({ config }) => config.name ?? `${getTableName(table)}_${config.columns.map((column) => ("name" in column ? column.name : "")).join("_")}_index`,
      ),
    ];
  });
  assert.ok(declared.length > 0);
  assert.deepEqual(declared.toSorted(), rows.map((row) => row.name).toSorted());
});
