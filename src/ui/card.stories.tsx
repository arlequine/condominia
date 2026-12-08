import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Card, CardContent, CardHeader, CardTitle } from "./card.tsx";
import { Skeleton } from "./skeleton.tsx";

const meta = { title: "Catálogo/Tarjeta", component: Card } satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ConContenido: Story = {
  render: () => (
    <Card className="max-w-sm">
      <CardHeader>
        <CardTitle>Tu vivienda</CardTitle>
      </CardHeader>
      <CardContent>Los Robles, sección Norte</CardContent>
    </Card>
  ),
};

/** El hueco de lo que está por llegar. */
export const Cargando: Story = {
  render: () => (
    <div role="status" className="grid max-w-sm gap-4">
      <span className="sr-only">Cargando…</span>
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-32" />
    </div>
  ),
};
