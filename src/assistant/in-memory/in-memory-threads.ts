// The conversations of one person, in memory, for the tests (src/assistant/ports.ts).
import { randomUUID } from "node:crypto";
import type { Threads } from "../ports.ts";

interface Store {
  threads: Map<string, { owner: string; lastAsked: number }>;
  questions: number; // a clock: what order the questions came in
}

export class InMemoryThreads implements Threads {
  private readonly store: Store;
  private readonly me: string;

  /** All the conversations, by id, with their owner; and who has the session. */
  constructor(owners: Record<string, string>, me: string, store?: Store) {
    this.store = store ?? { threads: new Map(Object.entries(owners).map(([id, owner]) => [id, { owner, lastAsked: 0 }])), questions: 0 };
    this.me = me;
  }

  /** The same conversations, for another person. */
  as(other: string): InMemoryThreads {
    return new InMemoryThreads({}, other, this.store);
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
