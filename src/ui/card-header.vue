<template>
  <div :class="$style.header"><slot /></div>
</template>

<style module lang="scss">
@layer ui {
  .header {
    display: grid;
    grid-template-rows: auto auto;
    align-items: start;
    gap: 0.5rem;
    padding-inline: 1.5rem;
  }
}
</style>
