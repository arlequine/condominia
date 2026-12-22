<template>
  <div :class="$style.skeleton" />
</template>

<style module lang="scss">
@layer ui {
  .skeleton {
    border-radius: var(--radius-md);
    background: var(--accent);
    animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
  }

  @keyframes pulse {
    50% {
      opacity: 0.5;
    }
  }
}
</style>
