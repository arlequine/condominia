<script setup lang="ts">
import type { Component } from "vue";
import Card from "../ui/card.vue";

defineProps<{ icon: Component; label: string; value: number }>();
</script>

<template>
  <Card :class="$style.figure">
    <component :is="icon" />
    <p>
      <span :class="$style.value">{{ value }}</span>
      <span :class="$style.label">{{ label }}</span>
    </p>
  </Card>
</template>

<style module lang="scss">
.figure {
  flex-direction: row;
  align-items: center;
  gap: 1rem;
  padding: 1rem;

  svg {
    width: 2rem;
    height: 2rem;
    color: var(--primary);
  }
}

.value {
  display: block;
  font-size: 1.875rem;
  font-weight: 600;
  line-height: 2.25rem;
}

.label {
  color: var(--muted-foreground);
  font-size: 0.875rem;
  line-height: 1.25rem;
}
</style>
