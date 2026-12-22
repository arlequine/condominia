<script lang="ts">
export interface Option {
  id: string;
  label: string;
}
</script>

<script setup lang="ts">
import { ChevronDownIcon } from "@lucide/vue";

defineOptions({ inheritAttrs: false });
defineProps<{ options: Option[] }>();
const chosen = defineModel<string>({ required: true });
</script>

<template>
  <div :class="$style.wrapper">
    <select v-bind="$attrs" v-model="chosen" :class="$style.select">
      <option v-for="{ id, label } in options" :key="id" :value="id">{{ label }}</option>
    </select>
    <ChevronDownIcon :class="$style.icon" aria-hidden="true" />
  </div>
</template>

<style module lang="scss">
@use "mixins" as *;

@layer ui {
  .wrapper {
    position: relative;
    width: fit-content;
  }

  .select {
    @include field;
    @include text-sm;

    height: 2.25rem;
    padding: 0.5rem 2.25rem 0.5rem 0.75rem;
    appearance: none;

    @include hover {
      background: var(--field-hover);
    }

    option {
      background: Canvas;
      color: CanvasText;
    }
  }

  .icon {
    position: absolute;
    top: 50%;
    right: 0.875rem;
    width: 1rem;
    height: 1rem;
    translate: 0 -50%;
    color: var(--muted-foreground);
    opacity: 0.5;
    pointer-events: none;
  }
}
</style>
