<script setup lang="ts">
defineProps<{ variant: "success" | "warning" | "secondary" }>();
</script>

<template>
  <span :class="$style.badge" :data-variant="variant"><slot /></span>
</template>

<style module lang="scss">
@layer ui {
  .badge {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: fit-content;
    padding: 0.125rem 0.5rem;
    border: 1px solid transparent;
    border-radius: 9999px;
    overflow: hidden;
    font-size: 0.75rem;
    font-weight: 500;
    line-height: 1rem;
    white-space: nowrap;

    &[data-variant="success"] {
      background: var(--accent);
      color: var(--accent-foreground);
    }

    &[data-variant="warning"] {
      background: var(--warning);
      color: var(--warning-foreground);
    }

    &[data-variant="secondary"] {
      background: var(--secondary);
      color: var(--secondary-foreground);
    }
  }
}
</style>
