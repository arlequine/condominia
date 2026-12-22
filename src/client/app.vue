<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";

// A change of screen does not reload the page, so a screen reader would say nothing.
const arrivedAt = ref("");
useRouter().afterEach((to, from) => {
  document.title = to.meta.title === undefined ? "CondominIA" : `${to.meta.title} · CondominIA`;
  if (from.matched.length > 0 && to.path !== from.path) arrivedAt.value = document.title;
});
</script>

<template>
  <RouterView />
  <p class="sr-only" aria-live="assertive">{{ arrivedAt }}</p>
</template>
