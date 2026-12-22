<script setup lang="ts">
import { Primitive } from "reka-ui";

const {
  variant = "default",
  size = "default",
  asChild = false,
} = defineProps<{
  variant?: "default" | "secondary" | "outline" | "ghost" | "destructive";
  size?: "default" | "sm" | "icon";
  /** The look of a button on what is inside, as a link. */
  asChild?: boolean;
}>();
</script>

<template>
  <Primitive as="button" :as-child="asChild" :class="$style.button" :data-variant="variant" :data-size="size"><slot /></Primitive>
</template>

<style module lang="scss">
@use "mixins" as *;

@layer ui {
  .button {
    @include text-sm;

    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    height: 2.25rem;
    padding: 0.5rem 1rem;
    border-radius: var(--radius-md);
    outline: none;
    font-weight: 500;
    white-space: nowrap;
    transition: all 150ms cubic-bezier(0.4, 0, 0.2, 1);

    @include focus-ring;

    &:has(> svg) {
      padding-inline: 0.75rem;
    }

    &:disabled {
      pointer-events: none;
      opacity: 0.5;
    }

    svg {
      flex-shrink: 0;
      width: 1rem;
      height: 1rem;
      pointer-events: none;
    }

    &[data-size="sm"] {
      gap: 0.375rem;
      height: 2rem;
      padding-inline: 0.75rem;

      &:has(> svg) {
        padding-inline: 0.625rem;
      }
    }

    &[data-size="icon"] {
      width: 2.25rem;
      padding: 0;
    }

    &[data-variant="default"] {
      background: var(--primary);
      color: var(--primary-foreground);

      @include hover {
        background: color-mix(in oklab, var(--primary) 90%, transparent);
      }
    }

    &[data-variant="secondary"] {
      background: var(--secondary);
      color: var(--secondary-foreground);

      @include hover {
        background: color-mix(in oklab, var(--secondary) 80%, transparent);
      }
    }

    &[data-variant="outline"] {
      border: 1px solid var(--outline-border);
      background: var(--outline);
      box-shadow: var(--shadow-xs);

      @include focus-ring(var(--shadow-xs));

      @include hover {
        background: var(--outline-hover);
        color: var(--accent-foreground);
      }
    }

    &[data-variant="ghost"] {
      @include hover {
        background: var(--ghost-hover);
        color: var(--accent-foreground);
      }
    }

    &[data-variant="destructive"] {
      background: var(--destructive-fill);
      color: var(--destructive-foreground);

      @include hover {
        background: color-mix(in oklab, var(--destructive) 90%, transparent);
      }
    }
  }
}
</style>
