import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PlusIcon, SearchIcon } from "lucide-react";
import { Button } from "./button.tsx";

const meta = { title: "Catálogo/Botón", component: Button, args: { children: "Guardar" } } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Principal: Story = {};
export const Secundario: Story = { args: { variant: "secondary" } };
export const Contorno: Story = { args: { variant: "outline" } };
export const Discreto: Story = { args: { variant: "ghost" } };
/** Solo para lo que no se puede deshacer. */
export const Peligroso: Story = { args: { variant: "destructive", children: "Desactivar cuenta" } };
export const Guardando: Story = { args: { disabled: true, children: "Guardando…" } };
export const ConIcono: Story = { args: { children: [<PlusIcon key="icon" />, "Nueva privada"] } };
/** Sin texto a la vista, necesita `aria-label`. */
export const SoloIcono: Story = { args: { size: "icon", variant: "outline", "aria-label": "Buscar", children: <SearchIcon /> } };
