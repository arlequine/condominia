<script setup lang="ts">
import Alert from "../ui/alert.vue";
import Button from "../ui/button.vue";

defineProps<{ message: string }>();
defineEmits<{ retry: [] }>();
</script>

<template>
  <div :class="$style.failed">
    <Alert variant="destructive">{{ message }}</Alert>
    <Button @click="$emit('retry')">Reintentar</Button>
  </div>
</template>

<style module lang="scss">
.failed {
  display: grid;
  gap: 1rem;
  max-width: 28rem;
  margin-inline: auto;
  padding: 1rem;
}
</style>
