// One retry of the model, and then the fallback (specs/asistente-reglamento.md, B-23 and B-24).
// Not modelRetryMiddleware nor modelFallbackMiddleware: neither withdraws what the failed call had already shown, the
// first makes an answer out of the error, and the second changes model after any failure, even a wrong key.
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { createMiddleware } from "langchain";
import { MODEL_START_TIMEOUT_MS } from "./limits.ts";
import { describeFailure, isTransient, ModelStartTimeout } from "./transient-failure.ts";

/** What the loop receives when a turn starts again: what it had said is not part of the answer. */
export const RESTART = { type: "restart" } as const;

export function resilientModel({ fallback, startTimeoutMs = MODEL_START_TIMEOUT_MS }: { fallback?: () => Promise<BaseChatModel>; startTimeoutMs?: number }) {
  return createMiddleware({
    name: "ResilientModel",
    wrapModelCall: async (request, handler) => {
      const { signal, writer } = request.runtime;
      const call = (model: typeof request.model) =>
        startingInTime(startTimeoutMs, (options) => handler({ ...request, model, modelSettings: { ...request.modelSettings, ...options } }));
      /** Starts the turn again after a failure that may not happen again, unless the question has no time left (B-08). */
      const restartAfter = (error: unknown, notice: string) => {
        if (signal?.aborted || !isTransient(error)) throw error;
        console.error(`${notice}: ${describeFailure(error)}`);
        writer?.(RESTART);
      };

      try {
        return await call(request.model);
      } catch (error) {
        restartAfter(error, "El modelo falló y se repite la llamada");
      }
      try {
        return await call(request.model);
      } catch (error) {
        if (fallback === undefined) throw error;
        restartAfter(error, "El modelo volvió a fallar y responde el de respaldo");
      }
      return call(await fallback());
    },
  });
}

/** Cancels the call if nothing of the answer arrives in time. Once it starts, only the limit of the question counts. */
async function startingInTime<T>(
  ms: number,
  call: (options: { signal: AbortSignal; callbacks: { handleLLMNewToken(): void }[] }) => Promise<T> | T,
): Promise<T> {
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(new ModelStartTimeout(`El modelo no empezó a responder en ${ms} ms`)), ms);
  try {
    return await call({ signal: late.signal, callbacks: [{ handleLLMNewToken: () => clearTimeout(timer) }] });
  } catch (error) {
    // Each provider fails its own way when it is cancelled.
    throw late.signal.aborted ? late.signal.reason : error;
  } finally {
    clearTimeout(timer);
  }
}
