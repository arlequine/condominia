import { ref, shallowRef } from "vue";

export interface FormAnswer {
  ok: boolean;
  message: string;
  /** Tells one answer from the next, even if they say the same: a screen reader has to say it again. */
  id: number;
}

/** A form that is sent to the API. `send` says what to tell the person, or throws a `Failure`. */
export function useForm(send: () => Promise<string>) {
  const answer = shallowRef<FormAnswer | null>(null);
  const sending = ref(false);

  async function submit(): Promise<void> {
    sending.value = true;
    const id = (answer.value?.id ?? 0) + 1;
    try {
      answer.value = { ok: true, message: await send(), id };
    } catch (error) {
      answer.value = { ok: false, message: (error as Error).message, id };
    } finally {
      sending.value = false;
    }
  }

  return { answer, sending, submit };
}
