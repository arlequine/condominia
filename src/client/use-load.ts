import { shallowRef, watchEffect } from "vue";
import type { ShallowRef } from "vue";
import type { Failure } from "./api.ts";

export interface Load<Data> {
  data: Readonly<ShallowRef<Data | undefined>>;
  failure: Readonly<ShallowRef<Failure | null>>;
  /** Reads again. What was shown stays until the answer arrives. */
  reload: () => Promise<void>;
}

/** What a screen reads from the API. It reads again when something `read` uses changes, like the page of a table. */
export function useLoad<Data>(read: () => Promise<Data>): Load<Data> {
  const data = shallowRef<Data>();
  const failure = shallowRef<Failure | null>(null);
  let last = 0;

  async function reload(): Promise<void> {
    // A slow answer must not replace the one of a later question.
    const mine = ++last;
    try {
      const answer = await read();
      if (mine !== last) return;
      data.value = answer;
      failure.value = null;
    } catch (error) {
      if (mine === last) failure.value = error as Failure;
    }
  }

  watchEffect(() => void reload());
  return { data, failure, reload };
}
