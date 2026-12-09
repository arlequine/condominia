// How good the search is for each minimum similarity.
import { MAX_MATCHES } from "../../src/rules/limits.ts";

export interface Outcome {
  expected: string | null;
  /** Every chunk, the closest first. */
  ranked: { title: string; similarity: number }[];
}

/** The similarity of the right answer, or null if it is not among the results even without a minimum. */
export function answerSimilarity({ expected, ranked }: Outcome): number | null {
  return ranked.slice(0, MAX_MATCHES).find((match) => match.title === expected)?.similarity ?? null;
}

export function score(outcomes: Outcome[], minimum: number) {
  const answerable = outcomes.filter((o) => o.expected !== null);
  const unanswerable = outcomes.filter((o) => o.expected === null);
  return {
    answerable: answerable.length,
    first: answerable.filter((o) => o.ranked[0]?.title === o.expected).length,
    found: answerable.filter((o) => (answerSimilarity(o) ?? -Infinity) >= minimum).length,
    unanswerable: unanswerable.length,
    silent: unanswerable.filter((o) => (o.ranked[0]?.similarity ?? -Infinity) < minimum).length,
  };
}

/**
 * Losing an answer is worse than an extra fragment, which the model can still discard (R-13). So: the highest
 * minimum that loses none, two hundredths lower for the questions nobody has thought of, rounded down.
 */
export function chooseMinimum(outcomes: Outcome[]): number {
  const similarities = outcomes.map(answerSimilarity).filter((similarity) => similarity !== null);
  return Math.floor((Math.min(...similarities) - 0.02) * 100) / 100;
}
