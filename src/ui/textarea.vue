<script setup lang="ts">
const text = defineModel<string>({ required: true });
</script>

<template>
  <textarea v-model="text" :class="$style.textarea" />
</template>

<style module lang="scss">
@use "mixins" as *;

@layer ui {
  .textarea {
    @include field;
    @include field-text;

    display: flex;
    min-height: 4rem;
    padding: 0.5rem 0.75rem;
    field-sizing: content;
  }
}
</style>
