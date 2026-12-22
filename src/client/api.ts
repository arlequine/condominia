// How the browser talks to the API (specs/api.md). Of the API it only imports its type, which is erased.
import { hc, parseResponse } from "hono/client";
import type { ClientResponse } from "hono/client";
import type { Api } from "../api/api.ts";
import type { ApiError } from "../api/answers.ts";
import { noteFailure } from "./session.ts";

export const v1 = hc<Api>("/").v1;

/** What a person is told when something was not possible. */
export class Failure extends Error {
  readonly code: string;
  constructor({ code, message }: ApiError["error"]) {
    super(message);
    this.code = code;
  }
}

/** When there is not even an answer of the API: the same words as API-06. */
const NO_ANSWER = { code: "UNAVAILABLE", message: "No se pudieron cargar los datos. Inténtalo de nuevo en unos minutos" };

function errorIn(thrown: unknown): ApiError["error"] {
  const { data } = (thrown as { detail?: { data?: Partial<ApiError> } }).detail ?? {};
  return data?.error ?? NO_ANSWER;
}

/** What it answered, or a `Failure`. */
export async function call<Response extends ClientResponse<any>>(request: Promise<Response>) {
  try {
    return await parseResponse(request);
  } catch (thrown) {
    const failure = new Failure(errorIn(thrown));
    noteFailure(failure.code, failure.message);
    throw failure;
  }
}
