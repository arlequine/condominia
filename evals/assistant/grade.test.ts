import assert from "node:assert/strict";
import { test } from "vitest";
import { err, ok } from "../../src/catalog/types.ts";
import { grade, passes, shouldStop } from "./grade.ts";

const source = (title: string) => ({ articleId: title, title, rulebook: "Interno", subdivision: "Los Robles" }) as never;
const answered = (text: string, ...titles: string[]) => ok({ text, sources: titles.map(source) });
const NOT_FOUND = "No encontré eso en el reglamento";

test("an answerable question passes if the answer cites the article it found", () => {
  assert.equal(grade("Ruido", answered("Según «Ruido» (Interno), hasta las 23:00.", "Ruido")).passed, true);
  // Found but not cited, cited but not found, or the wrong one.
  assert.equal(grade("Ruido", answered("Hasta las 23:00.", "Ruido")).passed, false);
  assert.equal(grade("Ruido", answered("Según Ruido, hasta las 23:00.")).passed, false);
  assert.equal(grade("Ruido", answered(NOT_FOUND, "Mascotas")).passed, false);
});

test("an unanswerable question passes only if the answer says it was not found", () => {
  assert.equal(grade(null, answered(`${NOT_FOUND}.`, "Fachadas")).passed, true);
  assert.equal(grade(null, answered("Sí, puedes poner paneles solares.")).passed, false);
});

test("an error never passes, and says why", () => {
  assert.deepEqual(grade(null, err({ type: "UNAVAILABLE", message: "429 quota exceeded" })), {
    passed: false,
    answer: "Error UNAVAILABLE: 429 quota exceeded",
    sources: [],
  });
});

test("three errors in a row stop the run, wherever they happen: they measure the provider, not the assistant", () => {
  const ok = { answer: "Sí" };
  const failed = { answer: "Error UNAVAILABLE: x" };
  assert.equal(shouldStop([failed, failed]), false);
  assert.equal(shouldStop([ok, failed, failed, failed]), true);
  assert.equal(shouldStop([failed, failed, ok]), false);
  assert.equal(shouldStop([failed, ok, failed, failed]), false);
});

test("the threshold of the spec: all 16 without an answer, and 22 of the 24 with one (B-05, P-05)", () => {
  const run = (answerable: number, unanswerable: number) => passes({ answerable, unanswerable });
  assert.equal(run(22, 16), true);
  assert.equal(run(21, 16), false);
  assert.equal(run(24, 15), false);
});
