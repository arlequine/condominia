// Client Component: only the browser knows which page it is on when it moves without reloading.
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export interface NavGroup {
  label: string;
  links: { href: string; label: string; icon: ReactNode }[];
}

export function NavLinks({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Menú principal">
      {groups.map((group) => (
        <div key={group.label} className="mt-6">
          <p className="mb-1 px-3 text-xs">{group.label}</p>
          {group.links.map(({ href, label, icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-sidebar-foreground/10 focus-visible:outline-2 focus-visible:outline-sidebar-primary aria-[current=page]:bg-sidebar-primary aria-[current=page]:text-sidebar-primary-foreground [&_svg]:size-4"
            >
              {icon}
              {label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
