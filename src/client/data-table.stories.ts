import type { Meta, StoryObj } from "@storybook/vue3-vite";
import Badge from "../ui/badge.vue";
import Button from "../ui/button.vue";
import type { Column } from "../ui/table.vue";
import { activityColumns } from "./activity-columns.ts";
import DataTable from "./data-table.vue";

interface Row {
  id: string;
  name: string;
  units: number;
}

const rows: Row[] = [
  { id: "1", name: "Las Lomas", units: 24 },
  { id: "2", name: "Los Robles", units: 41 },
  { id: "3", name: "Los Sauces", units: 30 },
];
const columns: Column<Row>[] = [
  { key: "name", header: "Privada", text: (row) => row.name },
  { key: "units", header: "Viviendas", text: (row) => row.units },
];

const meta: Meta = {
  title: "Pantallas/DataTable",
  args: {
    title: "Privadas",
    path: "/subdivisions",
    q: "",
    searchLabel: "Buscar privada",
    emptyMessage: "Todavía no hay privadas",
    columns,
    data: { rows, total: 43, page: 2, pages: 3 },
  },
  render: (args) => ({
    components: { Button, DataTable },
    setup: () => ({ args }),
    template: `<DataTable v-bind="args"><template #action><Button>Nueva privada</Button></template></DataTable>`,
  }),
};
export default meta;
type Story = StoryObj;

const none = { rows: [], total: 0, page: 1, pages: 1 };

export const ConDatos: Story = {};
export const Vacia: Story = { name: "Vacía", args: { data: none } };
export const SinResultados: Story = { args: { q: "zzz", data: none } };

/** Las 11:30 p. m. del 7 en México ya son el día 8 en UTC: se tiene que ver el 7. */
export const CeldaDeFecha: Story = {
  args: {
    title: "Actividad",
    path: "/activity",
    searchLabel: "Buscar por privada o correo",
    columns: activityColumns,
    data: {
      rows: [{ id: "1", action: "UNIT_BATCH_CREATED", occurredAt: "2026-12-08T05:30:00Z", subject: "Las Lomas", units: 24 }],
      total: 1,
      page: 1,
      pages: 1,
    },
  },
};

/** Varios datos en una celda. Con un texto muy largo se desplaza la tabla, nunca la página. */
export const CeldaCombinada: Story = {
  args: {
    title: "Cuentas",
    data: {
      rows: [
        { id: "1", name: "ana@valle-real.example", units: 1 },
        { id: "2", name: `${"nombre-muy-largo-".repeat(6)}@valle-real.example`, units: 1 },
      ],
      total: 2,
      page: 1,
      pages: 1,
    },
  },
  render: (args) => ({
    components: { Badge, DataTable },
    setup: () => ({ args }),
    template: `<DataTable v-bind="args"><template #name="{ row }">{{ row.name }} <Badge variant="success">Activa</Badge></template></DataTable>`,
  }),
};
