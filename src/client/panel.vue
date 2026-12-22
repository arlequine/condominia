<script setup lang="ts">
import Card from "../ui/card.vue";

defineProps<{ title: string }>();
</script>

<template>
  <Card :class="$style.panel">
    <h2 :class="$style.title">{{ title }}</h2>
    <slot />
  </Card>
</template>

<style module lang="scss">
.panel {
  gap: 0.75rem;
  padding-block: 1rem;
}

.title {
  padding-inline: 1rem;
  font-weight: 600;
}
</style>
