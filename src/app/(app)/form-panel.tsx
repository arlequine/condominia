// Client Component: it opens and closes. The form comes as children.
"use client";

import { PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../../ui/button.tsx";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "../../ui/sheet.tsx";

export function FormPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button>
          <PlusIcon />
          {title}
        </Button>
      </SheetTrigger>
      <SheetContent aria-describedby={undefined} className="overflow-y-auto bg-card">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <div className="px-4 pb-4">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
