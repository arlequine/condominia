import { evaluate, type RunResult } from "../adr/run.ts";
import { formatUsage } from "./cost.ts";
import { buildPrompt, formatComment, type JudgeModel } from "./review.ts";

export const defaultModel = "claude-opus-5-5";

/**
 * Exemption reviewer. Exit codes:
 *   0  nothing to review (stderr says so), or a review comment in stdout for the workflow to post
 *      and the call's tokens and cost in stderr (the job log);
 *   2  misconfigured or the model could not be asked: a person must look. Never a silent pass.
 *
 * Environment: the same as G3 (BASE_SHA, HEAD_SHA, PR_BODY), plus ANTHROPIC_API_KEY and,
 * optionally, REVIEW_MODEL (default claude-opus-5-5) to compare models on cost.
 */
export async function runReview(
  env: Record<string, string | undefined>,
  cwd: string,
  makeJudge: (apiKey: string, model: string) => JudgeModel,
): Promise<RunResult> {
  const evaluation = evaluate(env, cwd);
  if (!evaluation.ok) return evaluation.result;
  const { check, base, show } = evaluation;
  if (check.kind !== "exempted") return { code: 0, stdout: "", stderr: "Revisor: no hay excepción «Sin ADR» que revisar.\n" };

  const apiKey = env["ANTHROPIC_API_KEY"];
  if (!apiKey) return misconfigured("hay una excepción que revisar y falta ANTHROPIC_API_KEY.");
  // The policy comes from the base: a PR could rewrite its own copy to make any exemption valid.
  const adrPolicy = show(base, "docs/adr/README.md");
  if (adrPolicy === undefined) return misconfigured(`no hay docs/adr/README.md en ${base}.`);

  const model = env["REVIEW_MODEL"] || defaultModel;
  const input = { reason: check.reason, changes: check.changes, adrPolicy };
  try {
    const judgement = await makeJudge(apiKey, model)(buildPrompt(input));
    // The comment names the model that answered; the log line says what it cost.
    return {
      code: 0,
      stdout: formatComment(judgement.reply, input, judgement.model),
      stderr: formatUsage(judgement.model, judgement.usage),
    };
  } catch (error) {
    return { code: 2, stdout: "", stderr: `Revisor: no se pudo consultar el modelo: ${(error as Error).message}\n` };
  }
}

function misconfigured(message: string): RunResult {
  return { code: 2, stdout: "", stderr: `Revisor mal configurado: ${message}\n` };
}
