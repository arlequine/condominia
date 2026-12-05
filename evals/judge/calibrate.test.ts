import { expect, test } from "vitest";
import type { ModelReply } from "../../tools/guardrails/adr-review/review.ts";
import { calibrate, summarizeCase } from "./calibrate.ts";

const A: ModelReply = { kind: "verdict", verdict: { verdict: "accepted", reason: "" } };
const R: ModelReply = { kind: "verdict", verdict: { verdict: "rejected", reason: "" } };
const refusal: ModelReply = { kind: "refusal" };

test("a case takes the judge's majority verdict and is stable only if every trial agrees", () => {
  expect(summarizeCase({ id: 1, human: "accepted", replies: [A, A, R] })).toEqual({
    id: 1,
    human: "accepted",
    judge: "accepted",
    accepted: 2,
    rejected: 1,
    noVerdict: 0,
    stable: false,
  });
  expect(summarizeCase({ id: 2, human: "rejected", replies: [R, R, A] }).judge).toBe("rejected");
  expect(summarizeCase({ id: 3, human: "rejected", replies: [R, R, R] })).toMatchObject({ judge: "rejected", stable: true });
  expect(summarizeCase({ id: 4, human: "accepted", replies: [A, A] })).toMatchObject({ judge: "accepted", stable: true });
});

test("a tie, or no verdict at all, leaves the case undecided; a trial without verdict makes it unstable", () => {
  expect(summarizeCase({ id: 1, human: "accepted", replies: [A, R] }).judge).toBeUndefined();
  expect(summarizeCase({ id: 2, human: "accepted", replies: [refusal] })).toMatchObject({ judge: undefined, noVerdict: 1, stable: false });
  expect(summarizeCase({ id: 3, human: "accepted", replies: [A, A, refusal] })).toMatchObject({
    judge: "accepted",
    noVerdict: 1,
    stable: false,
  });
});

test("the matrix, agreement, kappa and the ids of each kind of error", () => {
  const result = calibrate([
    { id: 1, human: "accepted", replies: [A] },
    { id: 2, human: "accepted", replies: [A] },
    { id: 3, human: "accepted", replies: [R] },
    { id: 4, human: "rejected", replies: [R] },
    { id: 5, human: "rejected", replies: [A, A, R] },
    { id: 6, human: "rejected", replies: [refusal] },
  ]);

  expect(result.matrix).toEqual({ bothAccept: 2, bothReject: 1, falseAccept: 1, falseReject: 1, undecided: 1 });
  expect(result.agreement).toBe(3 / 6);
  // Over the 5 decided: observed 3/5; human accepts 3/5, judge 3/5; chance 0.36 + 0.16 = 0.52.
  expect(result.kappa).toBeCloseTo((0.6 - 0.52) / (1 - 0.52), 10);
  expect(result.falseAcceptIds).toEqual([5]);
  expect(result.falseRejectIds).toEqual([3]);
  expect(result.unstableIds).toEqual([5, 6]);
  expect(result.cases.map(({ id }) => id)).toEqual([1, 2, 3, 4, 5, 6]);
});

test("perfect agreement is kappa 1; a judge that always disagrees is below 0", () => {
  const perfect = calibrate([
    { id: 1, human: "accepted", replies: [A] },
    { id: 2, human: "rejected", replies: [R] },
  ]);
  expect(perfect.agreement).toBe(1);
  expect(perfect.kappa).toBe(1);

  const inverted = calibrate([
    { id: 1, human: "accepted", replies: [R] },
    { id: 2, human: "rejected", replies: [A] },
  ]);
  expect(inverted.agreement).toBe(0);
  expect(inverted.kappa).toBe(-1);
});

test("kappa is undefined when nothing was decided or when both always say the same", () => {
  expect(calibrate([]).kappa).toBeNull();
  expect(calibrate([]).agreement).toBe(0);
  expect(calibrate([{ id: 1, human: "accepted", replies: [refusal] }]).kappa).toBeNull();
  expect(
    calibrate([
      { id: 1, human: "accepted", replies: [A] },
      { id: 2, human: "accepted", replies: [A] },
    ]).kappa,
  ).toBeNull();
});
