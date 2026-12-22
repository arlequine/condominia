<template>
  <!-- Always with `for`, the id of its field. -->
  <label :class="$style.label"><slot /></label>
</template>

<style module lang="scss">
@layer ui {
  .label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1;
    user-select: none;
  }
}
</style>
