// The conversations of one person, in memory, for the tests (src/assistant/ports.ts).
import { randomUUID } from "node:crypto";
import { MAX_QUESTIONS_PER_DAY } from "../limits.ts";
import type { AskOutcome, Threads } from "../ports.ts";

interface Store {
  threads: Map<string, { owner: string; lastAsked: number }>;
  questions: number; // a clock: what order the questions came in
  asked: { by: string; minute: number }[];
  minute: number;
}

export class InMemoryThreads implements Threads {
  private readonly store: Store;
  private readonly me: string;

  /** All the conversations, by id, with their owner; and who has the session. */
  constructor(owners: Record<string, string>, me: string, store?: Store) {
    this.store = store ?? { threads: new Map(Object.entries(owners).map(([id, owner]) => [id, { owner, lastAsked: 0 }])), questions: 0, asked: [], minute: 0 };
    this.me = me;
  }

  /** The same conversations, for another person. */
  as(other: string): InMemoryThreads {
    return new InMemoryThreads({}, other, this.store);
  }

  async ask(threadId: string): Promise<AskOutcome> {
    if (this.store.threads.get(threadId)?.owner !== this.me) return "THREAD_NOT_FOUND";
    const { asked, minute } = this.store;
    if (asked.filter((question) => question.by === this.me && question.minute > minute - 24 * 60).length >= MAX_QUESTIONS_PER_DAY) return "QUESTION_LIMIT";
    asked.push({ by: this.me, minute });
    await this.touch(threadId);
    return "recorded";
  }

  minutesPass(minutes: number): void {
    this.store.minute += minutes;
  }

  async touch(threadId: string): Promise<boolean> {
    const thread = this.store.threads.get(threadId);
    if (thread?.owner !== this.me) return false;
    thread.lastAsked = ++this.store.questions;
    return true;
  }

  async latest(): Promise<string | null> {
    const mine = [...this.store.threads].filter(([, { owner }]) => owner === this.me);
    return mine.sort(([, a], [, b]) => b.lastAsked - a.lastAsked)[0]?.[0] ?? null;
  }

  async start(): Promise<string> {
    const id = randomUUID();
    this.store.threads.set(id, { owner: this.me, lastAsked: 0 });
    return id;
  }

  /** In which order its last question came, or 0 if none (for the tests). */
  lastAsked(threadId: string): number {
    return this.store.threads.get(threadId)?.lastAsked ?? 0;
  }
}
