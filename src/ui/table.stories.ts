import type { Meta, StoryObj } from "@storybook/vue3-vite";
import Table from "./table.vue";

/** La pieza básica. Una pantalla usa `DataTable`, que añade búsqueda, páginas y estado vacío. */
const meta: Meta = {
  title: "Catálogo/Tabla",
  render: () => ({
    components: { Table },
    setup: () => ({
      columns: [
        { key: "name", header: "Privada", text: (row: { name: string }) => row.name },
        { key: "units", header: "Viviendas", text: (row: { units: number }) => row.units },
      ],
      rows: [{ id: "1", name: "Los Robles", units: 41 }],
    }),
    template: `<Table label="Privadas" :columns="columns" :rows="rows" />`,
  }),
};
export default meta;

export const Basica: StoryObj = { name: "Básica" };
