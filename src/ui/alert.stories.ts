import { CircleAlertIcon, CircleCheckIcon } from "@lucide/vue";
import type { Meta, StoryObj } from "@storybook/vue3-vite";
import Alert from "./alert.vue";

const meta = {
  title: "Catálogo/Alerta",
  component: Alert,
  render: (args) => ({
    components: { Alert, CircleAlertIcon, CircleCheckIcon },
    setup: () => ({ args }),
    template: `<Alert v-bind="args">
      <template #icon><CircleAlertIcon v-if="args.variant === 'destructive'" /><CircleCheckIcon v-else /></template>{{ args.default }}
    </Alert>`,
  }),
} satisfies Meta<typeof Alert>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Exito: Story = { name: "Éxito", args: { default: "Privada Los Robles creada" } };
export const Fallo: Story = { args: { variant: "destructive", default: "El correo o la contraseña no son correctos" } };
export const VariosErrores: Story = {
  args: { variant: "destructive", default: "La vivienda 1 ya existe\nLa vivienda 2 ya existe\nLa vivienda 3 está repetida en el lote" },
};
