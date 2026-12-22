<script setup lang="ts">
import { DoorClosedIcon, FenceIcon, HistoryIcon, HouseIcon, MessageCircleQuestionIcon, UsersIcon } from "@lucide/vue";
import { computed } from "vue";
import type { Component } from "vue";
import type { Role } from "../catalog/types.ts";
import { canOpen } from "../dashboards/pages.ts";
import type { PagePath } from "../dashboards/pages.ts";

const { role } = defineProps<{ role: Role }>();

const NAVIGATION: { label: string; links: { to: PagePath; label: string; icon: Component }[] }[] = [
  {
    label: "General",
    links: [
      { to: "/", label: "Inicio", icon: HouseIcon },
      { to: "/assistant", label: "Asistente", icon: MessageCircleQuestionIcon },
    ],
  },
  {
    label: "Estructura",
    links: [
      { to: "/subdivisions", label: "Privadas", icon: FenceIcon },
      { to: "/units", label: "Viviendas", icon: DoorClosedIcon },
    ],
  },
  { label: "Personas", links: [{ to: "/accounts", label: "Cuentas", icon: UsersIcon }] },
  { label: "Operación", links: [{ to: "/activity", label: "Actividad", icon: HistoryIcon }] },
];

const groups = computed(() =>
  NAVIGATION.map(({ label, links }) => ({ label, links: links.filter(({ to }) => canOpen(role, to)) })).filter(({ links }) => links.length > 0),
);
</script>

<template>
  <nav aria-label="Menú principal">
    <div v-for="group in groups" :key="group.label" :class="$style.group">
      <p :class="$style.label">{{ group.label }}</p>
      <!-- The router marks the current one with aria-current. -->
      <RouterLink v-for="{ to, label, icon } in group.links" :key="to" :to="to" :class="$style.link"><component :is="icon" />{{ label }}</RouterLink>
    </div>
  </nav>
</template>

<style module lang="scss">
.group {
  margin-top: 1.5rem;
}

.label {
  margin-bottom: 0.25rem;
  padding-inline: 0.75rem;
  font-size: 0.75rem;
  line-height: 1rem;
}

.link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: var(--radius-md);
  font-size: 0.875rem;
  line-height: 1.25rem;

  svg {
    width: 1rem;
    height: 1rem;
  }

  @media (hover: hover) {
    &:hover {
      background: color-mix(in oklab, var(--sidebar-foreground) 10%, transparent);
    }
  }

  &:focus-visible {
    outline: 2px solid var(--sidebar-primary);
  }

  &[aria-current="page"] {
    background: var(--sidebar-primary);
    color: var(--sidebar-primary-foreground);
  }
}
</style>
