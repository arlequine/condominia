import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { Alert, AlertTitle } from "./alert.tsx";

const meta = { title: "Catálogo/Alerta", component: Alert } satisfies Meta<typeof Alert>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Exito: Story = {
  name: "Éxito",
  args: { role: "status", children: [<CircleCheckIcon key="icon" />, <AlertTitle key="title">Privada Los Robles creada</AlertTitle>] },
};

export const Fallo: Story = {
  args: {
    variant: "destructive",
    children: [<CircleAlertIcon key="icon" />, <AlertTitle key="title">El correo o la contraseña no son correctos</AlertTitle>],
  },
};

export const VariosErrores: Story = {
  args: {
    variant: "destructive",
    children: [
      <CircleAlertIcon key="icon" />,
      <AlertTitle key="title" className="line-clamp-none whitespace-pre-line">
        {"La vivienda 1 ya existe\nLa vivienda 2 ya existe\nLa vivienda 3 está repetida en el lote"}
      </AlertTitle>,
    ],
  },
};
