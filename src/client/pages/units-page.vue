<script setup lang="ts">
import { listQuery } from "../../dashboards/list-params.ts";
import type { ListParams } from "../../dashboards/list-params.ts";
import type { UnitRow } from "../../dashboards/types.ts";
import type { Column } from "../../ui/table.vue";
import { call, v1 } from "../api.ts";
import CreateUnitsForm from "../create-units-form.vue";
import DataTable from "../data-table.vue";
import FormPanel from "../form-panel.vue";
import Loaded from "../loaded.vue";
import { useLoad } from "../use-load.ts";

const props = defineProps<ListParams>();
const units = useLoad(() => call(v1.units.$get({ query: listQuery(props) })));
// Without it there is no form, but the table is still useful.
const { data: subdivisions } = useLoad(async () =>
  (await call(v1["manageable-subdivisions"].$get())).map(({ id, name, section, residential }) => ({ id, label: `${residential} / ${section} / ${name}` })),
);

const columns: Column<UnitRow>[] = [
  { key: "label", header: "Vivienda", text: (row) => row.label },
  { key: "subdivision", header: "Privada", text: (row) => row.subdivision },
  { key: "section", header: "Sección", text: (row) => row.section },
];
</script>

<template>
  <Loaded v-slot="{ data }" :load="units">
    <DataTable title="Viviendas" path="/units" :q="q" search-label="Buscar vivienda" empty-message="Todavía no hay viviendas" :columns="columns" :data="data">
      <template #action>
        <FormPanel v-if="subdivisions?.length" title="Agregar viviendas">
          <CreateUnitsForm :subdivisions="subdivisions" @created="units.reload" />
        </FormPanel>
      </template>
    </DataTable>
  </Loaded>
</template>
