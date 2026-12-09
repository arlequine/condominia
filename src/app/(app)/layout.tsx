// The frame of every page behind a session. Hiding a link protects nothing: each page checks the access again.
import { Building2Icon, DoorClosedIcon, FenceIcon, HistoryIcon, HouseIcon, LogOutIcon, MessageCircleQuestionIcon, UsersIcon } from "lucide-react";
import type { ReactNode } from "react";
import { listSections } from "../../catalog/postgres/catalog-queries.ts";
import type { Role } from "../../catalog/types.ts";
import { canOpen } from "../../dashboards/pages.ts";
import type { PagePath } from "../../dashboards/pages.ts";
import { Alert, AlertTitle } from "../../ui/alert.tsx";
import { Button } from "../../ui/button.tsx";
import { transactAs } from "../../web/database.ts";
import { requireAccess } from "../../web/session.ts";
import { logOutAction } from "../actions.ts";
import { ThemeToggle } from "../theme-toggle.tsx";
import { MobileMenu } from "./mobile-menu.tsx";
import { NavLinks } from "./nav-links.tsx";
import type { NavGroup } from "./nav-links.tsx";

const ROLE_NAMES = { admin: "Administración", guard: "Guardia", resident: "Residente" };

// Icons go as elements: a function cannot travel from a Server to a Client Component.
const NAVIGATION: { label: string; links: { href: PagePath; label: string; icon: ReactNode }[] }[] = [
  {
    label: "General",
    links: [
      { href: "/", label: "Inicio", icon: <HouseIcon /> },
      { href: "/assistant", label: "Asistente", icon: <MessageCircleQuestionIcon /> },
    ],
  },
  {
    label: "Estructura",
    links: [
      { href: "/subdivisions", label: "Privadas", icon: <FenceIcon /> },
      { href: "/units", label: "Viviendas", icon: <DoorClosedIcon /> },
    ],
  },
  { label: "Personas", links: [{ href: "/accounts", label: "Cuentas", icon: <UsersIcon /> }] },
  { label: "Operación", links: [{ href: "/activity", label: "Actividad", icon: <HistoryIcon /> }] },
];

function navigationOf(role: Role): NavGroup[] {
  return NAVIGATION.map(({ label, links }) => ({ label, links: links.filter(({ href }) => canOpen(role, href)) })).filter(
    ({ links }) => links.length > 0,
  );
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  const access = await requireAccess();
  if (access.kind !== "granted") {
    return (
      <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-4 p-4">
        <Alert>
          <AlertTitle className="line-clamp-none">
            {access.kind === "deactivated" ? "Cuenta desactivada" : "Tu cuenta no tiene acceso a CondominIA"}
          </AlertTitle>
        </Alert>
        <LogOut />
      </main>
    );
  }

  const { id, role } = access.actor;
  const residentials = new Set((await listSections(transactAs(id))).map((section) => section.residential));

  const menu = (
    <>
      <p className="flex items-center gap-2 px-3 text-lg font-semibold text-sidebar-foreground">
        <Building2Icon className="size-5 text-sidebar-primary" aria-hidden="true" />
        CondominIA
      </p>
      <NavLinks groups={navigationOf(role)} />
    </>
  );

  return (
    <div className="min-h-svh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="hidden bg-sidebar p-4 text-sidebar-foreground md:sticky md:top-0 md:block md:h-svh md:overflow-y-auto">
        {menu}
      </aside>
      <div>
        <header className="flex items-center gap-2 border-b bg-card px-4 py-2">
          <MobileMenu>{menu}</MobileMenu>
          <span className="text-sm text-muted-foreground">{[...residentials, ROLE_NAMES[role]].join(" · ")}</span>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <LogOut />
          </div>
        </header>
        <main className="p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}

function LogOut() {
  return (
    <form action={logOutAction}>
      <Button variant="ghost">
        <LogOutIcon />
        <span className="max-sm:sr-only">Cerrar sesión</span>
      </Button>
    </form>
  );
}
