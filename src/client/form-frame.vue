<script setup lang="ts">
// A form that is sent to the API: its fields, its button and what it was told.
import FormMessage from "./form-message.vue";
import type { FormAnswer } from "./use-form.ts";

defineProps<{ answer: FormAnswer | null }>();
defineEmits<{ send: [] }>();
</script>

<template>
  <!-- novalidate: what is wrong is said by the API, in its own words. -->
  <form :class="$style.form" novalidate @submit.prevent="$emit('send')">
    <slot />
    <FormMessage :answer="answer" />
  </form>
</template>

<style module lang="scss">
.form {
  display: grid;
  gap: 1rem;
}
</style>
