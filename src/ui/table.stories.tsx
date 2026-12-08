import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table.tsx";

/** La pieza básica. Una pantalla usa `DataTable`, que añade búsqueda, páginas y estado vacío. */
const meta = { title: "Catálogo/Tabla", component: Table } satisfies Meta<typeof Table>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Basica: Story = {
  name: "Básica",
  render: () => (
    <Table aria-label="Privadas">
      <TableHeader>
        <TableRow>
          <TableHead>Privada</TableHead>
          <TableHead>Viviendas</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Los Robles</TableCell>
          <TableCell>41</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};
