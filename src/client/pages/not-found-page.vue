<script setup lang="ts">
import Alert from "../../ui/alert.vue";
import Button from "../../ui/button.vue";
</script>

<template>
  <main :class="$style.main">
    <Alert>Esta página no existe</Alert>
    <Button as-child><RouterLink to="/">Ir a Inicio</RouterLink></Button>
  </main>
</template>

<style module lang="scss">
.main {
  display: grid;
  gap: 1rem;
  max-width: 28rem;
  margin-inline: auto;
  padding: 1rem;
}
</style>
