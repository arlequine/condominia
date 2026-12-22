import type { Meta, StoryObj } from "@storybook/vue3-vite";
import CardContent from "./card-content.vue";
import CardHeader from "./card-header.vue";
import Card from "./card.vue";
import Skeleton from "./skeleton.vue";

const meta = { title: "Catálogo/Tarjeta", component: Card } satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ConContenido: Story = {
  render: () => ({
    components: { Card, CardContent, CardHeader },
    template: `<Card style="max-width: 24rem">
      <CardHeader><h2>Tu vivienda</h2></CardHeader>
      <CardContent>Los Robles, sección Norte</CardContent>
    </Card>`,
  }),
};

/** El hueco de lo que está por llegar. */
export const Cargando: Story = {
  render: () => ({
    components: { Skeleton },
    template: `<div role="status" style="display: grid; gap: 1rem; max-width: 24rem">
      <span class="sr-only">Cargando…</span>
      <Skeleton style="width: 10rem; height: 2rem" />
      <Skeleton style="height: 8rem" />
    </div>`,
  }),
};
