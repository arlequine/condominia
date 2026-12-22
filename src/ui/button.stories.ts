import { PlusIcon, SearchIcon } from "@lucide/vue";
import type { Meta, StoryObj } from "@storybook/vue3-vite";
import Button from "./button.vue";

const meta = { title: "Catálogo/Botón", component: Button, args: { default: "Guardar" } } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Principal: Story = {};
export const Secundario: Story = { args: { variant: "secondary" } };
export const Contorno: Story = { args: { variant: "outline" } };
export const Discreto: Story = { args: { variant: "ghost" } };
/** Solo para lo que no se puede deshacer. */
export const Peligroso: Story = { args: { variant: "destructive", default: "Desactivar cuenta" } };
export const Guardando: Story = { render: () => ({ components: { Button }, template: "<Button disabled>Guardando…</Button>" }) };
export const ConIcono: Story = { render: () => ({ components: { Button, PlusIcon }, template: "<Button><PlusIcon />Nueva privada</Button>" }) };
/** Sin texto a la vista, necesita `aria-label`. */
export const SoloIcono: Story = {
  render: () => ({ components: { Button, SearchIcon }, template: `<Button size="icon" variant="outline" aria-label="Buscar"><SearchIcon /></Button>` }),
};
/** Un enlace con aspecto de botón. */
export const Enlace: Story = {
  render: () => ({ components: { Button }, template: `<Button as-child variant="outline" size="sm"><RouterLink to="/units">Siguiente</RouterLink></Button>` }),
};
