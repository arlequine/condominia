<script setup lang="ts" generic="Data">
// What a screen shows while it reads, when it cannot, and when it has its data (consultas C-01 and C-14).
import Alert from "../ui/alert.vue";
import Failed from "./failed.vue";
import Loading from "./loading.vue";
import type { Load } from "./use-load.ts";

const { load } = defineProps<{ load: Load<Data> }>();
defineSlots<{ default: (props: { data: Data }) => unknown }>();
const { data, failure, reload } = load;
</script>

<template>
  <Alert v-if="failure?.code === 'FORBIDDEN'" variant="destructive">{{ failure.message }}</Alert>
  <Failed v-else-if="failure" :message="failure.message" @retry="reload" />
  <slot v-else-if="data !== undefined" :data="data as Data" />
  <Loading v-else />
</template>
