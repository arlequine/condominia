<script setup lang="ts">
const { variant = "default" } = defineProps<{ variant?: "default" | "destructive" }>();
</script>

<template>
  <!-- An icon, if there is one, goes in its slot. What is said keeps its line breaks. -->
  <div role="alert" :class="$style.alert" :data-variant="variant">
    <slot name="icon" />
    <div :class="$style.text"><slot /></div>
  </div>
</template>

<style module lang="scss">
@use "mixins" as *;

@layer ui {
  .alert {
    @include text-sm;

    display: grid;
    grid-template-columns: 1fr;
    align-items: start;
    width: 100%;
    padding: 0.75rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    background: var(--card);
    color: var(--card-foreground);

    &:has(> svg) {
      grid-template-columns: 1rem 1fr;
      column-gap: 0.75rem;
    }

    > svg {
      width: 1rem;
      height: 1rem;
      translate: 0 0.125rem;
    }

    &[data-variant="destructive"] {
      color: var(--destructive);
    }
  }

  .text {
    min-height: 1rem;
    font-weight: 500;
    letter-spacing: -0.025em;
    white-space: pre-line;
  }
}
</style>
