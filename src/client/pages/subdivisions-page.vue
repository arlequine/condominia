<script setup lang="ts">
import { listQuery } from "../../dashboards/list-params.ts";
import type { ListParams } from "../../dashboards/list-params.ts";
import type { SubdivisionRow } from "../../dashboards/types.ts";
import type { Column } from "../../ui/table.vue";
import { call, v1 } from "../api.ts";
import CreateSubdivisionForm from "../create-subdivision-form.vue";
import DataTable from "../data-table.vue";
import FormPanel from "../form-panel.vue";
import Loaded from "../loaded.vue";
import { useLoad } from "../use-load.ts";

const props = defineProps<ListParams>();
const subdivisions = useLoad(() => call(v1.subdivisions.$get({ query: listQuery(props) })));
// Without it there is no form, but the table is still useful.
const { data: sections } = useLoad(async () =>
  (await call(v1["manageable-sections"].$get())).map(({ id, name, residential }) => ({ id, label: `${residential} / ${name}` })),
);

const columns: Column<SubdivisionRow>[] = [
  { key: "name", header: "Privada", text: (row) => row.name },
  { key: "section", header: "Sección", text: (row) => `${row.residential} / ${row.section}` },
  { key: "units", header: "Viviendas", text: (row) => row.units },
];
</script>

<template>
  <Loaded v-slot="{ data }" :load="subdivisions">
    <DataTable
      title="Privadas"
      path="/subdivisions"
      :q="q"
      search-label="Buscar privada"
      empty-message="Todavía no hay privadas"
      :columns="columns"
      :data="data"
    >
      <template #action>
        <FormPanel v-if="sections?.length" title="Nueva privada">
          <CreateSubdivisionForm :sections="sections" @created="subdivisions.reload" />
        </FormPanel>
      </template>
    </DataTable>
  </Loaded>
</template>
