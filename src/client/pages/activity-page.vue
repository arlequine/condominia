<script setup lang="ts">
import { listQuery } from "../../dashboards/list-params.ts";
import type { ListParams } from "../../dashboards/list-params.ts";
import { activityColumns } from "../activity-columns.ts";
import { call, v1 } from "../api.ts";
import DataTable from "../data-table.vue";
import Loaded from "../loaded.vue";
import { useLoad } from "../use-load.ts";

const props = defineProps<ListParams>();
const activity = useLoad(() => call(v1.activity.$get({ query: listQuery(props) })));
</script>

<template>
  <Loaded v-slot="{ data }" :load="activity">
    <DataTable
      title="Actividad"
      path="/activity"
      :q="q"
      search-label="Buscar por privada o correo"
      empty-message="Todavía no hay actividad"
      :columns="activityColumns"
      :data="data"
    />
  </Loaded>
</template>
