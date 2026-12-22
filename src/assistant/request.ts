// What POST /v1/assistant/answers accepts (specs/asistente-reglamento.md §5). It comes from the browser: nothing is trusted.

export type Decision = { id: string; approve: boolean };
export type AssistantRequest = { question: string; threadId: string } | { threadId: string; decisions: Decision[] };

export function readRequest(body: unknown): AssistantRequest {
  const fields: Record<string, unknown> = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  // Missing or not theirs: THREAD_NOT_FOUND (B-15).
  const threadId = typeof fields["threadId"] === "string" ? fields["threadId"] : "";
  if (!("decisions" in fields)) return { question: typeof fields["question"] === "string" ? fields["question"] : "", threadId };
  // A question never carries a decision, and what cannot be read decides nothing (B-18).
  if ("question" in fields || !Array.isArray(fields["decisions"]) || !fields["decisions"].every(isDecision)) return { threadId, decisions: [] };
  // Only the id and what was decided: the version stays on the server (B-20).
  return { threadId, decisions: fields["decisions"].map(({ id, approve }) => ({ id, approve })) };
}

function isDecision(value: unknown): value is Decision {
  return typeof value === "object" && value !== null && typeof (value as Decision).id === "string" && typeof (value as Decision).approve === "boolean";
}
