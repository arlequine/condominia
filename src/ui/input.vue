<script setup lang="ts">
const text = defineModel<string>({ required: true });
</script>

<template>
  <input v-model="text" :class="$style.input" />
</template>

<style module lang="scss">
@use "mixins" as *;

@layer ui {
  .input {
    @include field;
    @include field-text;

    height: 2.25rem;
    padding: 0.25rem 0.75rem;
  }
}
</style>
