import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "./button.tsx";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "./sheet.tsx";

/** Para los formularios y el menú del teléfono. Siempre con título: es lo que anuncia un lector de pantalla. */
const meta = { title: "Catálogo/Panel", component: Sheet } satisfies Meta<typeof Sheet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Cerrado: Story = {
  render: (args) => (
    <Sheet {...args}>
      <SheetTrigger asChild>
        <Button>Nueva privada</Button>
      </SheetTrigger>
      <SheetContent aria-describedby={undefined} className="bg-card">
        <SheetHeader>
          <SheetTitle>Nueva privada</SheetTitle>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
};

// Out of the docs page: open, it would cover the rest.
export const Abierto: Story = { ...Cerrado, args: { defaultOpen: true }, tags: ["!autodocs"] };
