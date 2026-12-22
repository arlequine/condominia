<script setup lang="ts">
import { CheckIcon, XIcon } from "@lucide/vue";
import { ref } from "vue";
import type { Exchange } from "../assistant/chat.ts";
import type { Decision } from "../assistant/request.ts";
import Alert from "../ui/alert.vue";
import Button from "../ui/button.vue";
import CardContent from "../ui/card-content.vue";
import CardHeader from "../ui/card-header.vue";
import Card from "../ui/card.vue";
import Skeleton from "../ui/skeleton.vue";

const { exchange } = defineProps<{ exchange: Exchange }>();
const emit = defineEmits<{ decide: [decisions: Decision[]] }>();

// What was decided of each approval, until all of them are.
const decided = ref<Record<string, boolean>>({});

function choose(id: string, approve: boolean) {
  decided.value[id] = approve;
  const all = exchange.approvals.map((approval) => ({ id: approval.id, approve: decided.value[approval.id] }));
  if (!all.every((decision): decision is Decision => decision.approve !== undefined)) return;
  decided.value = {};
  emit("decide", all);
}
</script>

<template>
  <Card>
    <CardHeader>
      <p :class="$style.asked">Preguntaste</p>
      <p :class="$style.question">{{ exchange.question }}</p>
    </CardHeader>
    <!-- aria-live: a screen reader hears the answer when it changes. As text, never as HTML. -->
    <CardContent aria-live="polite" :class="$style.content">
      <Skeleton v-if="exchange.status === 'waiting'" :class="$style.waiting" />
      <p v-if="exchange.status === 'consulting'" :class="$style.note">Consultando…</p>
      <p v-if="exchange.answer !== ''" :class="$style.answer">{{ exchange.answer }}</p>
      <!-- What the database says of the article, never what the model said (B-19). -->
      <Alert v-for="{ id, title, rulebook, subdivision } in exchange.approvals" :key="id" :class="$style.approval">
        <span>{{ `¿Retirar ${title} (${rulebook}, ${subdivision})?` }}</span>
        <span v-if="id in decided">{{ decided[id] ? "Aprobado" : "Rechazado" }}</span>
        <span v-else :class="$style.choices">
          <Button type="button" size="sm" @click="choose(id, true)"><CheckIcon />Aprobar</Button>
          <Button type="button" size="sm" variant="outline" @click="choose(id, false)"><XIcon />Rechazar</Button>
        </span>
      </Alert>
      <Alert v-if="exchange.error !== null" variant="destructive" :class="$style.error">{{ exchange.error }}</Alert>
      <div v-if="exchange.sources.length > 0" :class="$style.note">
        <p :class="$style.sources">Artículos consultados</p>
        <ul :class="$style.list">
          <li v-for="{ articleId, title, rulebook, subdivision } in exchange.sources" :key="articleId">
            {{ `${title} · ${rulebook} · ${subdivision}` }}
          </li>
        </ul>
      </div>
    </CardContent>
  </Card>
</template>

<style module lang="scss">
.asked,
.note {
  color: var(--muted-foreground);
  font-size: 0.875rem;
  line-height: 1.25rem;
}

.question {
  font-weight: 600;
  line-height: 1;
  white-space: pre-wrap;
}

.content {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.waiting {
  width: 50%;
  height: 1rem;
}

.answer {
  white-space: pre-wrap;
}

.approval > * {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  color: var(--muted-foreground);
  font-weight: 400;
  letter-spacing: normal;
}

.choices {
  display: flex;
  gap: 0.5rem;
}

.error > * {
  color: color-mix(in oklab, var(--destructive) 90%, transparent);
  font-weight: 400;
  letter-spacing: normal;
}

.sources {
  font-weight: 500;
}

.list {
  padding-left: 1.25rem;
  list-style: disc;
}
</style>
