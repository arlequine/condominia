<script setup lang="ts">
// Their last conversation, as they left it (specs/asistente-reglamento.md §5).
import { call, v1 } from "../api.ts";
import Chat from "../chat.vue";
import Loaded from "../loaded.vue";
import { useLoad } from "../use-load.ts";

const latest = useLoad(() => call(v1.assistant.threads.latest.$get()));
</script>

<template>
  <Loaded v-slot="{ data }" :load="latest"><Chat :opened="data.threadId" :resumed="data.exchanges" /></Loaded>
</template>
