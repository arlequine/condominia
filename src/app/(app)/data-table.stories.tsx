import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Badge } from "../../ui/badge.tsx";
import { Button } from "../../ui/button.tsx";
import { activityColumns } from "./activity/columns.ts";
import { DataTable } from "./data-table.tsx";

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

const meta = {
  title: "Pantallas/DataTable",
  component: DataTable<Row>,
  args: {
    title: "Privadas",
    path: "/subdivisions",
    q: "",
    searchLabel: "Buscar privada",
    emptyMessage: "Todavía no hay privadas",
    columns: [
      { header: "Privada", cell: (row) => row.name },
      { header: "Viviendas", cell: (row) => row.units },
    ],
    data: { rows, total: 43, page: 2, pages: 3 },
    action: <Button>Nueva privada</Button>,
  },
} satisfies Meta<typeof DataTable<Row>>;
export default meta;
type Story = StoryObj<typeof meta>;

const none = { rows: [], total: 0, page: 1, pages: 1 };

export const ConDatos: Story = {};
export const Vacia: Story = { name: "Vacía", args: { data: none } };
export const SinResultados: Story = { args: { q: "zzz", data: none } };

/** Las 11:30 p. m. del 7 en México ya son el día 8 en UTC: se tiene que ver el 7. */
export const CeldaDeFecha: Story = {
  render: () => (
    <DataTable
      title="Actividad"
      path="/activity"
      q=""
      searchLabel="Buscar por privada o correo"
      emptyMessage="Todavía no hay actividad"
      columns={activityColumns}
      data={{
        rows: [{ id: "1", action: "UNIT_BATCH_CREATED", occurredAt: new Date("2026-12-08T05:30:00Z"), subject: "Las Lomas", units: 24 }],
        total: 1,
        page: 1,
        pages: 1,
      }}
    />
  ),
};

/** Varios datos en una celda. Con un texto muy largo se desplaza la tabla, nunca la página. */
export const CeldaCombinada: Story = {
  args: {
    title: "Cuentas",
    columns: [
      {
        header: "Cuenta",
        cell: (row) => (
          <span className="flex items-center gap-2">
            {row.name} <Badge variant="success">Activa</Badge>
          </span>
        ),
      },
      { header: "Viviendas", cell: (row) => row.units },
    ],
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
};
