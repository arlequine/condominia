<script setup lang="ts">
// Home: a different dashboard for each role (consultas C-09 and C-10).
import { DoorClosedIcon, FenceIcon, UsersIcon } from "@lucide/vue";
import type { SubdivisionRow } from "../../dashboards/types.ts";
import Button from "../../ui/button.vue";
import Table from "../../ui/table.vue";
import type { Column } from "../../ui/table.vue";
import { activityColumns } from "../activity-columns.ts";
import { call, v1 } from "../api.ts";
import Figure from "../figure.vue";
import Loaded from "../loaded.vue";
import Panel from "../panel.vue";
import { useLoad } from "../use-load.ts";

const home = useLoad(() => call(v1.home.$get()));

const subdivisionColumns: Column<SubdivisionRow>[] = [
  { key: "name", header: "Privada", text: (row) => row.name },
  { key: "units", header: "Viviendas", text: (row) => row.units },
];
</script>

<template>
  <Loaded v-slot="{ data }" :load="home">
    <div :class="$style.screen">
      <h1 :class="$style.title">Inicio</h1>

      <div v-if="data.role !== 'resident'" :class="$style.figures">
        <Figure :icon="FenceIcon" label="Privadas" :value="data.counts.subdivisions" />
        <Figure :icon="DoorClosedIcon" label="Viviendas" :value="data.counts.units" />
        <Figure v-if="data.role === 'admin'" :icon="UsersIcon" label="Cuentas activas" :value="data.counts.activeAccounts" />
      </div>

      <template v-if="data.role === 'admin'">
        <Panel title="Requiere tu atención">
          <p v-if="data.counts.invitations === 0" :class="$style.note">Nada pendiente</p>
          <div v-else :class="$style.pending">
            <span>{{ data.counts.invitations === 1 ? "1 invitación sin activar" : `${data.counts.invitations} invitaciones sin activar` }}</span>
            <Button as-child><RouterLink to="/accounts">Revisar</RouterLink></Button>
          </div>
        </Panel>
        <Panel title="Actividad reciente">
          <p v-if="data.activity.length === 0" :class="$style.note">Todavía no hay actividad</p>
          <Table v-else label="Actividad reciente" :columns="activityColumns" :rows="data.activity" />
        </Panel>
      </template>

      <Panel v-else-if="data.role === 'guard'" title="Privadas de tu sección">
        <p v-if="data.subdivisions.length === 0" :class="$style.note">Todavía no hay privadas</p>
        <Table v-else label="Privadas de tu sección" :columns="subdivisionColumns" :rows="data.subdivisions" />
      </Panel>

      <Panel v-else title="Tu vivienda">
        <div v-for="unit in data.units" :key="unit.id" :class="$style.unit">
          <p :class="$style.title">Vivienda {{ unit.label }}</p>
          <p :class="$style.place">{{ unit.subdivision }}, sección {{ unit.section }}</p>
        </div>
      </Panel>
    </div>
  </Loaded>
</template>

<style module lang="scss">
.screen {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}

.title {
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 2rem;
}

.figures {
  display: grid;
  gap: 1rem;

  @media (width >= 40rem) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.note {
  padding-inline: 1rem;
  color: var(--muted-foreground);
}

.pending {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-inline: 1rem;
}

.unit {
  padding-inline: 1rem;
}

.place {
  color: var(--muted-foreground);
}
</style>
