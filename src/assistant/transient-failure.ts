// Which failures of a model may not happen again (specs/asistente-reglamento.md §2). Each provider tells it its own way.
import { getRetryable } from "@langchain/core/errors";

const CONNECTION_CODES = new Set(["ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "EAI_AGAIN", "EPIPE", "ETIMEDOUT", "UND_ERR_SOCKET"]);
// fetch in Node, a body that is cut, and a Worker.
const CONNECTION_MESSAGES = /^(fetch failed|terminated|Network connection lost\.?)$/;
// Anthropic can fail once it is already answering: there is no status then.
const STREAM_ERRORS = new Set(["overloaded_error", "api_error", "rate_limit_error"]);

/** The model did not start to answer in time. */
export class ModelStartTimeout extends Error {
  override name = "ModelStartTimeout";
}

/** Only what is known to be transient: anything else would happen again, or is a mistake of ours. */
export function isTransient(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error instanceof ModelStartTimeout) return true;
  // LangChain marks what waiting does not solve, such as having no credit left.
  if (getRetryable(error) === false) return false;
  const status = statusOf(error);
  if (status !== undefined) return status === 429 || status >= 500;
  const { code, error: body } = error as { code?: unknown; error?: { error?: { type?: unknown } } };
  if (typeof code === "string" && CONNECTION_CODES.has(code)) return true;
  if (typeof body?.error?.type === "string") return STREAM_ERRORS.has(body.error.type);
  if (error.name.startsWith("APIConnection") || CONNECTION_MESSAGES.test(error.message)) return true;
  // MiddlewareError and fetch keep the original one here.
  return isTransient(error.cause);
}

/** What can be logged of a failure: its message may repeat what was asked (B-14). */
export function describeFailure(error: unknown): string {
  if (!(error instanceof Error)) return "Error";
  return [error.name, statusOf(error)].filter((part) => part !== undefined).join(" ");
}

function statusOf(error: Error): number | undefined {
  const { status, status_code } = error as { status?: unknown; status_code?: unknown };
  return [status, status_code].find((value) => typeof value === "number");
}
