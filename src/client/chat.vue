<script setup lang="ts">
// It shows the answer as it arrives. What it shows of each event is decided in src/assistant/chat.ts.
import { MessageSquarePlusIcon, SendIcon } from "@lucide/vue";
import { computed, onUnmounted, ref } from "vue";
import { asked, decodeEvents, neverAsked, showEvent } from "../assistant/chat.ts";
import type { Exchange } from "../assistant/chat.ts";
import { messages } from "../assistant/messages.ts";
import type { AssistantRequest, Decision } from "../assistant/request.ts";
import Button from "../ui/button.vue";
import Label from "../ui/label.vue";
import Textarea from "../ui/textarea.vue";
import { call, v1 } from "./api.ts";
import ChatExchange from "./chat-exchange.vue";

const { opened, resumed } = defineProps<{ opened: string; resumed: Exchange[] }>();

const unavailable = { type: "error", code: "ASSISTANT_UNAVAILABLE", message: messages.assistantUnavailable() } as const;

const threadId = ref(opened);
const exchanges = ref<Exchange[]>([...resumed]);
const question = ref("");
const starting = ref(false);
// An approval waits for the person, not for the server: another question can be asked (B-18).
const answering = computed(() => exchanges.value.some(({ status }) => status === "waiting" || status === "consulting" || status === "writing"));

// Whoever asked leaves: the server stops answering.
const left = new AbortController();
onUnmounted(() => left.abort());

/** Always one the server started, never an id of the browser (B-15). `clear`: what was shown goes too. */
async function startNew(clear: boolean) {
  starting.value = true;
  try {
    threadId.value = (await call(v1.assistant.threads.$post())).threadId;
    if (clear) exchanges.value = [];
  } catch {
    // The conversation that was open stays: it can be asked for again.
  } finally {
    starting.value = false;
  }
}

async function ask() {
  const text = question.value;
  const before = exchanges.value;
  // What was pending is rejected, as the model will receive it (B-18).
  exchanges.value = [
    ...exchanges.value.map((exchange): Exchange =>
      exchange.status === "approval" ? { ...exchange, status: "error", error: messages.withdrawalRejected(), approvals: [] } : exchange,
    ),
    asked(text),
  ];
  question.value = "";
  const refused = await send(exchanges.value.length - 1, { question: text, threadId: threadId.value });
  if (refused) exchanges.value = [...before, exchanges.value.at(-1)!];
}

/** Only once each approval of the question is decided, all of them at once (B-18). */
async function decide(index: number, decisions: Decision[]) {
  exchanges.value[index] = { ...exchanges.value[index]!, status: "waiting", approvals: [] };
  await send(index, { threadId: threadId.value, decisions });
}

/** Whether the server refused the question, and nothing changed. */
async function send(index: number, body: AssistantRequest): Promise<boolean> {
  const show = (event: Parameters<typeof showEvent>[1]) => (exchanges.value[index] = showEvent(exchanges.value[index]!, event));
  let ended = false;
  let refused = false;
  try {
    const response = await fetch(v1.assistant.answers.$path(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: left.signal,
    });
    if (!response.ok || response.body === null) throw new Error(`HTTP ${response.status}`);
    for await (const received of decodeEvents(response.body)) {
      ended ||= received.type === "done" || received.type === "error" || received.type === "approval";
      refused ||= neverAsked(received);
      show(received);
      // Deleted, or not theirs: the next question goes to a new one, and what was shown stays (§5).
      if (received.type === "error" && received.code === "THREAD_NOT_FOUND") await startNew(false);
    }
  } catch {
    // Nothing to add: what failed is the connection, not the question.
  }
  if (!ended) show(unavailable);
  return refused;
}
</script>

<template>
  <div :class="$style.screen">
    <div :class="$style.top">
      <div>
        <h1 :class="$style.title">Asistente</h1>
        <p :class="$style.note">
          Pregunta por el reglamento de tu privada. El asistente puede equivocarse. Recuerda lo que preguntas en esta conversación durante 90 días. No escribas
          nombres, teléfonos ni otros datos personales.
        </p>
      </div>
      <Button type="button" variant="outline" :disabled="answering || starting" @click="startNew(true)"><MessageSquarePlusIcon />Nueva conversación</Button>
    </div>
    <ChatExchange v-for="(exchange, i) in exchanges" :key="`${threadId}-${i}`" :exchange="exchange" @decide="(decisions) => decide(i, decisions)" />
    <form :class="$style.form" @submit.prevent="ask">
      <Label for="question">Tu pregunta</Label>
      <Textarea id="question" v-model="question" placeholder="¿Hasta qué hora puedo poner música?" />
      <Button type="submit" :disabled="answering || starting" :class="$style.send"><SendIcon />Preguntar</Button>
    </form>
  </div>
</template>

<style module lang="scss">
.screen {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 48rem;
  margin-inline: auto;
}

.top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.title {
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 2rem;
}

.note {
  color: var(--muted-foreground);
  font-size: 0.875rem;
  line-height: 1.25rem;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.send {
  align-self: flex-end;
}
</style>
