<template>
  <div :class="$style.content"><slot /></div>
</template>

<style module lang="scss">
@layer ui {
  .content {
    padding-inline: 1.5rem;
  }
}
</style>
