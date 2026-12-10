// What the assistant needs from outside (specs/asistente-reglamento.md §5). Always for whoever has the session:
// no operation receives who asks (B-15).

export interface Threads {
  /** Records a question in that conversation. False if it does not exist or is not theirs, which look the same (B-15). */
  touch(threadId: string): Promise<boolean>;
  /** Their conversation with the most recent question, or null if they have none. */
  latest(): Promise<string | null>;
  /** A new, empty conversation of theirs. */
  start(): Promise<string>;
}
