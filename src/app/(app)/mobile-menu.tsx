// Client Component: it opens and closes. The menu inside comes as children, so this file does not import it.
"use client";

import { MenuIcon } from "lucide-react";
import { useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { Button } from "../../ui/button.tsx";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "../../ui/sheet.tsx";

export function MobileMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // The frame stays when the page changes, so choosing a link has to close the menu.
  const closeOnLink = (event: MouseEvent) => {
    if ((event.target as Element).closest("a")) setOpen(false);
  };
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Abrir menú" className="md:hidden">
          <MenuIcon />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        aria-describedby={undefined}
        className="gap-0 bg-sidebar p-4 text-sidebar-foreground"
        onClick={closeOnLink}
      >
        <SheetTitle className="sr-only">Menú</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}
