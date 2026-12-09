import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { articles, cases } from "./cases.ts";
import { answerSimilarity, chooseMinimum, score } from "./measure.ts";

const ranked = (...pairs: [string, number][]) => pairs.map(([title, similarity]) => ({ title, similarity }));
const outcomes = [
  { expected: "A", ranked: ranked(["A", 0.9], ["B", 0.2]) },
  { expected: "B", ranked: ranked(["A", 0.8], ["B", 0.558], ["B", 0.1]) },
  { expected: null, ranked: ranked(["A", 0.6]) },
  { expected: null, ranked: ranked(["A", 0.3]) },
];
const sixth = { expected: "Z", ranked: ranked(["A", 0.9], ["A", 0.9], ["A", 0.9], ["A", 0.9], ["A", 0.9], ["Z", 0.8]) };

describe("measure", () => {
  test("the similarity of an answer is that of its closest chunk, if it is among the results", () => {
    assert.deepEqual([...outcomes, sixth].map(answerSimilarity), [0.9, 0.558, null, null, null]);
  });

  test("a minimum keeps some answers and silences some questions without one", () => {
    assert.deepEqual(score(outcomes, 0.5), { answerable: 2, first: 1, found: 2, unanswerable: 2, silent: 1 });
    assert.deepEqual(score(outcomes, 0.7), { answerable: 2, first: 1, found: 1, unanswerable: 2, silent: 2 });
    assert.deepEqual(score([sixth, { expected: null, ranked: [] }], -1), { answerable: 1, first: 0, found: 0, unanswerable: 1, silent: 1 });
  });

  test("the minimum chosen loses no answer, with some margin", () => {
    assert.equal(chooseMinimum(outcomes), 0.53);
  });
});

describe("cases", () => {
  test("every expected article exists, and every article is asked for in both sets", () => {
    for (const set of ["tuning", "holdout"]) {
      const asked = new Set(cases.filter((c) => c.set === set && c.expected !== null).map((c) => c.expected));
      assert.deepEqual([...asked].sort(), Object.keys(articles).sort());
    }
  });

  test("no question is repeated", () => {
    assert.equal(new Set(cases.map((c) => c.question)).size, cases.length);
  });
});
