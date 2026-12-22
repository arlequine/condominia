<script setup lang="ts">
import Label from "../ui/label.vue";

/** `field`: the id of what goes inside. */
defineProps<{ label: string; field: string }>();
</script>

<template>
  <div :class="$style.field">
    <Label :for="field">{{ label }}</Label>
    <slot />
  </div>
</template>

<style module lang="scss">
.field {
  display: grid;
  gap: 0.5rem;
}
</style>
