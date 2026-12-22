import type { Meta, StoryObj } from "@storybook/vue3-vite";
import Button from "./button.vue";
import Sheet from "./sheet.vue";

/** Para los formularios y el menú del teléfono. Siempre con título: es lo que anuncia un lector de pantalla. */
const meta = {
  title: "Catálogo/Panel",
  component: Sheet,
  args: { title: "Nueva privada" },
  render: (args) => ({
    components: { Button, Sheet },
    setup: () => ({ args }),
    template: `<Sheet v-bind="args"><template #trigger><Button>Nueva privada</Button></template></Sheet>`,
  }),
} satisfies Meta<typeof Sheet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Cerrado: Story = {};

// Out of the docs page: open, it would cover the rest.
export const Abierto: Story = { args: { open: true }, tags: ["!autodocs"] };
