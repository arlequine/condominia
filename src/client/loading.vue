<script setup lang="ts">
import Skeleton from "../ui/skeleton.vue";
</script>

<template>
  <div role="status" :class="$style.loading">
    <span class="sr-only">Cargando…</span>
    <Skeleton :class="$style.title" />
    <Skeleton :class="$style.search" />
    <Skeleton :class="$style.content" />
  </div>
</template>

<style module lang="scss">
.loading {
  display: grid;
  gap: 1rem;
}

.title {
  width: 10rem;
  height: 2rem;
}

.search {
  max-width: 28rem;
  height: 2.25rem;
}

.content {
  height: 18rem;
}
</style>
