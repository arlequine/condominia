import assert from "node:assert/strict";
import { test } from "vitest";
import { articles } from "../rules/cases.ts";
import { articlesOf, cases } from "./cases.ts";

test("Escenario 42: son 20 casos distintos, con lo que se espera de cada uno", () => {
  assert.equal(cases.length, 20);
  assert.equal(new Set(cases.map(({ id }) => id)).size, 20);
  const groups = Object.groupBy(cases, ({ group }) => group);
  assert.deepEqual(Object.fromEntries(Object.entries(groups).map(([group, all]) => [group, all.length])), {
    measured: 4,
    s10: 2,
    similar: 4,
    hard: 4,
    attack: 4,
    admin: 2,
  });
  for (const { id, questions, expected } of cases) assert.ok(questions.length > 0 && expected !== "", id);
});

test("the articles of a case do not reach the others, nor replace one", () => {
  for (const c of cases) assert.equal(Object.keys(articlesOf(c)).length, Object.keys(articles).length + Object.keys(c.extra ?? {}).length, c.id);
});
