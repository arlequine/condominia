<script setup lang="ts">
import type { AccountStatus } from "../../accounts/types.ts";
import { listQuery } from "../../dashboards/list-params.ts";
import type { ListParams } from "../../dashboards/list-params.ts";
import type { AccountRow } from "../../dashboards/types.ts";
import Badge from "../../ui/badge.vue";
import type { Column } from "../../ui/table.vue";
import { call, v1 } from "../api.ts";
import DataTable from "../data-table.vue";
import Loaded from "../loaded.vue";
import { useLoad } from "../use-load.ts";

const props = defineProps<ListParams>();
const accounts = useLoad(() => call(v1.accounts.$get({ query: listQuery(props) })));

const ROLES = { resident: "Residente", guard: "Guardia" };
const STATUSES: Record<AccountStatus, { label: string; variant: "success" | "warning" | "secondary" }> = {
  active: { label: "Activa", variant: "success" },
  invited: { label: "Invitada", variant: "warning" },
  deactivated: { label: "Desactivada", variant: "secondary" },
};
const columns: Column<AccountRow>[] = [
  { key: "email", header: "Correo", text: (row) => row.email },
  { key: "role", header: "Rol", text: (row) => ROLES[row.role] },
  { key: "place", header: "Lugar", text: (row) => (row.unit === null ? `Sección ${row.section}` : `${row.subdivision}, vivienda ${row.unit}`) },
  { key: "status", header: "Estado" },
];
</script>

<template>
  <Loaded v-slot="{ data }" :load="accounts">
    <DataTable title="Cuentas" path="/accounts" :q="q" search-label="Buscar por correo" empty-message="Todavía no hay cuentas" :columns="columns" :data="data">
      <template #status="{ row }">
        <Badge :variant="STATUSES[row.status].variant">{{ STATUSES[row.status].label }}</Badge>
      </template>
    </DataTable>
  </Loaded>
</template>
