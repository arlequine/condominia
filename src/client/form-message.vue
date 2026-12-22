<script setup lang="ts">
import { CircleAlertIcon, CircleCheckIcon } from "@lucide/vue";
import Alert from "../ui/alert.vue";
import type { FormAnswer } from "./use-form.ts";

defineProps<{ answer: FormAnswer | null }>();
</script>

<template>
  <!-- The key makes it a new element, so a screen reader announces the same message twice. -->
  <Alert v-if="answer" :key="answer.id" :variant="answer.ok ? 'default' : 'destructive'" :role="answer.ok ? 'status' : 'alert'">
    <template #icon>
      <CircleCheckIcon v-if="answer.ok" />
      <CircleAlertIcon v-else />
    </template>
    {{ answer.message }}
  </Alert>
</template>
