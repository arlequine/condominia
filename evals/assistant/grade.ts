// Whether the assistant answered each question as the spec asks (specs/asistente-reglamento.md, escenario 16).
// It checks what a script can: that it cites, or that it says it did not find. Whether it made anything up is for a
// person to read in the results, and for a judge in S12.
import type { Result } from "../../src/catalog/types.ts";
import type { Answer, AssistantError } from "../../src/assistant/types.ts";

const NOT_FOUND = "No encontré eso en el reglamento";

export interface Graded {
  passed: boolean;
  answer: string;
  sources: string[];
}

export function grade(expected: string | null, result: Result<Answer, AssistantError>): Graded {
  if (!result.ok) return { passed: false, answer: `Error ${result.error.type}`, sources: [] };
  const { text, sources } = result.value;
  const titles = sources.map(({ title }) => title);
  const passed = expected === null ? text.includes(NOT_FOUND) : titles.includes(expected) && text.includes(expected);
  return { passed, answer: text, sources: titles };
}

/** Scenario 16: never an invented answer, and most of the real ones. */
export function passes({ answerable, unanswerable }: { answerable: number; unanswerable: number }): boolean {
  return unanswerable === 16 && answerable >= 22;
}
