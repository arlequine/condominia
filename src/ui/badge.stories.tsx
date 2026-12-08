import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Badge } from "./badge.tsx";

const meta = { title: "Catálogo/Etiqueta", component: Badge } satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Activa: Story = { args: { variant: "success", children: "Activa" } };
export const Pendiente: Story = { args: { variant: "warning", children: "Invitada" } };
export const Inactiva: Story = { args: { variant: "secondary", children: "Desactivada" } };
