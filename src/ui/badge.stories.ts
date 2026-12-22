import type { Meta, StoryObj } from "@storybook/vue3-vite";
import Badge from "./badge.vue";

const meta = { title: "Catálogo/Etiqueta", component: Badge } satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Activa: Story = { args: { variant: "success", default: "Activa" } };
export const Pendiente: Story = { args: { variant: "warning", default: "Invitada" } };
export const Inactiva: Story = { args: { variant: "secondary", default: "Desactivada" } };
