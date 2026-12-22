<script setup lang="ts">
// A button that opens a form beside the screen.
import { PlusIcon } from "@lucide/vue";
import Button from "../ui/button.vue";
import Sheet from "../ui/sheet.vue";

defineProps<{ title: string }>();
</script>

<template>
  <Sheet :title="title" :class="$style.panel">
    <template #trigger>
      <Button><PlusIcon />{{ title }}</Button>
    </template>
    <div :class="$style.form"><slot /></div>
  </Sheet>
</template>

<style module lang="scss">
.panel {
  overflow-y: auto;
}

.form {
  padding: 0 1rem 1rem;
}
</style>
