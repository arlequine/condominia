import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Input } from "./input.tsx";
import { Label } from "./label.tsx";
import { NativeSelect, NativeSelectOption } from "./native-select.tsx";
import { Textarea } from "./textarea.tsx";

/** Un campo siempre lleva su `Label`, unida por `htmlFor` e `id`. */
const meta = { title: "Catálogo/Campos", component: Input } satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Texto: Story = {
  args: { id: "name" },
  render: (args) => (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="name">Nombre</Label>
      <Input {...args} />
    </div>
  ),
};

export const ConError: Story = { ...Texto, args: { id: "name", defaultValue: "Los Robles", "aria-invalid": true } };
export const Deshabilitado: Story = { ...Texto, args: { id: "name", defaultValue: "Los Robles", disabled: true } };

export const Selector: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="section">Sección</Label>
      <NativeSelect id="section">
        <NativeSelectOption>Valle Real / Norte</NativeSelectOption>
        <NativeSelectOption>Valle Real / Sur</NativeSelectOption>
      </NativeSelect>
    </div>
  ),
};

export const VariasLineas: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Label htmlFor="labels">Viviendas</Label>
      <Textarea id="labels" defaultValue={"1\n2\n14-B"} />
    </div>
  ),
};
