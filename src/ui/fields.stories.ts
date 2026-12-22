import type { Meta, StoryObj } from "@storybook/vue3-vite";
import Input from "./input.vue";
import Label from "./label.vue";
import NativeSelect from "./native-select.vue";
import Textarea from "./textarea.vue";

/** Un campo siempre lleva su `Label`, unida por `for` e `id`. */
const meta = { title: "Catálogo/Campos", component: Input, args: { modelValue: "" } } satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;

const field = (id: string, label: string, template: string, data: object = {}) => ({
  render: () => ({
    components: { Input, Label, NativeSelect, Textarea },
    data: () => ({ value: "", ...data }),
    template: `<div style="display: grid; gap: 0.5rem; max-width: 24rem"><Label for="${id}">${label}</Label>${template}</div>`,
  }),
});

export const Texto: Story = field("name", "Nombre", `<Input id="name" v-model="value" />`);
export const ConError: Story = field("name", "Nombre", `<Input id="name" v-model="value" aria-invalid="true" />`, { value: "Los Robles" });
export const Deshabilitado: Story = field("name", "Nombre", `<Input id="name" v-model="value" disabled />`, { value: "Los Robles" });
export const Selector: Story = field("section", "Sección", `<NativeSelect id="section" v-model="value" :options="options" />`, {
  value: "1",
  options: [
    { id: "1", label: "Valle Real / Norte" },
    { id: "2", label: "Valle Real / Sur" },
  ],
});
export const VariasLineas: Story = field("labels", "Viviendas", `<Textarea id="labels" v-model="value" />`, { value: "1\n2\n14-B" });
