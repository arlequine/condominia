// How much the judge agrees with a person (S6, topic 6). Pure: verdicts in, numbers out.
//
// - Confusion matrix: the person's verdict against the judge's (majority of its trials).
// - Agreement: share of cases where both say the same.
// - Cohen's kappa: agreement corrected by what two raters would reach by chance with
//   these base rates. With 7 accepted and 5 rejected, guessing reaches ~50%; kappa says
//   how far above chance the judge is (1 perfect, 0 chance, negative worse than chance).
// - False accepts: exemptions the person rejects and the judge lets through. For a
//   guardrail that is the expensive error.
// - Stability: cases where the judge did not give the same verdict in every trial.
import type { ModelReply, Verdict } from "../../tools/guardrails/adr-review/review.ts";

type Label = Verdict["verdict"];

export interface CaseResult {
  id: number;
  human: Label;
  /** One reply per trial. */
  replies: ModelReply[];
}

export interface CaseSummary {
  id: number;
  human: Label;
  /** The judge's majority verdict; undefined on a tie or without verdicts. */
  judge: Label | undefined;
  accepted: number;
  rejected: number;
  noVerdict: number;
  stable: boolean;
}

export interface Calibration {
  cases: CaseSummary[];
  matrix: { bothAccept: number; bothReject: number; falseAccept: number; falseReject: number; undecided: number };
  agreement: number;
  kappa: number | null;
  falseAcceptIds: number[];
  falseRejectIds: number[];
  unstableIds: number[];
}

export function summarizeCase({ id, human, replies }: CaseResult): CaseSummary {
  const verdicts = replies.flatMap((r) => (r.kind === "verdict" ? [r.verdict.verdict] : []));
  const accepted = verdicts.filter((v) => v === "accepted").length;
  const rejected = verdicts.length - accepted;
  const judge = accepted > rejected ? "accepted" : rejected > accepted ? "rejected" : undefined;
  const noVerdict = replies.length - verdicts.length;
  return { id, human, judge, accepted, rejected, noVerdict, stable: noVerdict === 0 && (accepted === 0 || rejected === 0) };
}

export function calibrate(results: CaseResult[]): Calibration {
  const cases = results.map(summarizeCase);
  const decided = cases.filter((c) => c.judge !== undefined);
  const count = (human: Label, judge: Label) => decided.filter((c) => c.human === human && c.judge === judge).length;
  const matrix = {
    bothAccept: count("accepted", "accepted"),
    bothReject: count("rejected", "rejected"),
    falseAccept: count("rejected", "accepted"),
    falseReject: count("accepted", "rejected"),
    undecided: cases.length - decided.length,
  };
  return {
    cases,
    matrix,
    // Undecided cases count as disagreement: a judge that cannot decide does not agree.
    agreement: cases.length === 0 ? 0 : (matrix.bothAccept + matrix.bothReject) / cases.length,
    kappa: kappa(matrix, decided.length),
    falseAcceptIds: decided.filter((c) => c.human === "rejected" && c.judge === "accepted").map((c) => c.id),
    falseRejectIds: decided.filter((c) => c.human === "accepted" && c.judge === "rejected").map((c) => c.id),
    unstableIds: cases.filter((c) => !c.stable).map((c) => c.id),
  };
}

function kappa({ bothAccept, bothReject, falseAccept, falseReject }: Calibration["matrix"], n: number): number | null {
  if (n === 0) return null;
  const observed = (bothAccept + bothReject) / n;
  const humanAccept = (bothAccept + falseReject) / n;
  const judgeAccept = (bothAccept + falseAccept) / n;
  const chance = humanAccept * judgeAccept + (1 - humanAccept) * (1 - judgeAccept);
  return chance === 1 ? null : (observed - chance) / (1 - chance);
}
