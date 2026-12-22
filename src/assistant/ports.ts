// What the assistant needs from outside (specs/asistente-reglamento.md §5). Always for whoever has the session:
// no operation receives who asks (B-15).

/** What happened with a question: only a recorded one goes on. */
export type AskOutcome = "recorded" | "THREAD_NOT_FOUND" | "QUESTION_LIMIT";

export interface Threads {
  /**
   * Records a question in that conversation, and counts it for whoever asks, also if several come at once (B-22). If it
   * is not theirs, or they have none left in 24 hours, nothing changes.
   */
  ask(threadId: string): Promise<AskOutcome>;
  /** Continues that conversation without asking: deciding an approval does not count. False if it does not exist or is not theirs, which look the same (B-15). */
  touch(threadId: string): Promise<boolean>;
  /** Their conversation with the most recent question, or null if they have none. */
  latest(): Promise<string | null>;
  /** A new, empty conversation of theirs. */
  start(): Promise<string>;
}
