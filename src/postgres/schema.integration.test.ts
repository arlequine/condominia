// src/postgres/schema.ts against the database that the migrations create. The queries are typed with it: if it lies, they
// compile and fail, or read null where the types say there is a value.
import assert from "node:assert/strict";
import { getTableColumns, getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { afterAll, test } from "vitest";
import * as schema from "./schema.ts";
import { localPool } from "./test-support.ts";

const pool = localPool();
afterAll(() => pool.end());

const tables = Object.values(schema).filter((value) => is(value, PgTable));

test("every table and column is the one in the database: name, type and whether it can be null", async () => {
  const { rows } = await pool.query(
    `select c.relname || '.' || a.attname as name, replace(format_type(a.atttypid, a.atttypmod), 'extensions.', '') as type, a.attnotnull as "notNull"
     from pg_attribute a join pg_class c on c.oid = a.attrelid
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
     order by 1`,
  );
  const declared = tables.flatMap((table) =>
    Object.values(getTableColumns(table)).map((column) => ({
      name: `${getTableName(table)}.${column.name}`,
      type: column.getSQLType(),
      notNull: column.notNull,
    })),
  );
  const byName = (a: { name: string }, b: { name: string }) => (a.name < b.name ? -1 : 1);
  assert.ok(declared.length > 0);
  assert.deepEqual(declared.toSorted(byName), rows.toSorted(byName));
});
