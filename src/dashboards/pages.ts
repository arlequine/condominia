// Which pages each role opens (specs/consultas.md, C-01). What each one shows is up to RLS.
import type { Role } from "../catalog/types.ts";

export const PAGE_PATHS = ["/", "/subdivisions", "/units", "/accounts", "/activity", "/assistant"] as const;
export type PagePath = (typeof PAGE_PATHS)[number];

const ROLES: Record<PagePath, Role[]> = {
  "/": ["admin", "guard", "resident"],
  "/subdivisions": ["admin", "guard"],
  "/units": ["admin", "guard"],
  "/accounts": ["admin"],
  "/activity": ["admin"],
  "/assistant": ["admin", "guard", "resident"],
};

export function canOpen(role: Role, path: PagePath): boolean {
  return ROLES[path].includes(role);
}
