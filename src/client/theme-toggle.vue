<script setup lang="ts">
import { MoonIcon, SunIcon } from "@lucide/vue";
import { computed } from "vue";
import Button from "../ui/button.vue";
import { changeTheme, theme } from "./theme.ts";

const next = computed(() => (theme.value === "dark" ? "light" : "dark"));
const label = computed(() => (next.value === "dark" ? "Cambiar a tema oscuro" : "Cambiar a tema claro"));
</script>

<template>
  <Button variant="ghost" size="icon" :aria-label="label" :title="label" @click="changeTheme(next)">
    <MoonIcon v-if="next === 'dark'" />
    <SunIcon v-else />
  </Button>
</template>
