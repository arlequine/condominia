<script setup lang="ts">
import { XIcon } from "@lucide/vue";
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from "reka-ui";

defineOptions({ inheritAttrs: false });
const { side = "right", hideTitle = false } = defineProps<{
  /** Always there: it is what a screen reader announces. */
  title: string;
  hideTitle?: boolean;
  side?: "left" | "right";
}>();
const open = defineModel<boolean>("open", { default: false });
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogTrigger as-child><slot name="trigger" /></DialogTrigger>
    <DialogPortal>
      <DialogOverlay :class="$style.overlay" />
      <DialogContent v-bind="$attrs" :class="$style.content" :data-side="side" :aria-describedby="undefined">
        <DialogTitle :class="hideTitle ? 'sr-only' : $style.title">{{ title }}</DialogTitle>
        <slot />
        <DialogClose :class="$style.close"><XIcon /><span class="sr-only">Cerrar</span></DialogClose>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style module lang="scss">
@use "mixins" as *;

@layer ui {
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 50;
    background: var(--overlay);
  }

  .content {
    position: fixed;
    inset-block: 0;
    z-index: 50;
    display: flex;
    flex-direction: column;
    gap: 1rem;
    width: 75%;
    height: 100%;
    background: var(--card);
    box-shadow: var(--shadow-lg);

    @media (width >= 40rem) {
      max-width: 24rem;
    }

    &[data-side="right"] {
      right: 0;
      border-left: 1px solid var(--border);
    }

    &[data-side="left"] {
      left: 0;
      border-right: 1px solid var(--border);
    }
  }

  .title {
    padding: 1rem;
    color: var(--foreground);
    font-weight: 600;
  }

  .close {
    position: absolute;
    top: 1rem;
    right: 1rem;
    border-radius: 0.125rem;
    opacity: 0.7;
    transition: opacity 150ms;

    @include hover {
      opacity: 1;
    }

    &:focus {
      outline: none;
      box-shadow:
        0 0 0 2px var(--background),
        0 0 0 4px var(--ring);
    }

    svg {
      width: 1rem;
      height: 1rem;
    }
  }
}
</style>
