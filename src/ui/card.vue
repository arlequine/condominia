<template>
  <div :class="$style.card"><slot /></div>
</template>

<style module lang="scss">
@layer ui {
  .card {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    padding-block: 1.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    background: var(--card);
    box-shadow: var(--shadow-sm);
    color: var(--card-foreground);
  }
}
</style>
