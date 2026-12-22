// What a table shows travels in the address (?q=robles&page=2): it can be shared, and the server reads it.
// Anyone can write anything there, so nothing is trusted (specs/consultas.md, C-06 and C-07).
import type { PagePath } from "./pages.ts";

const MAX_SEARCH_LENGTH = 80;

export interface ListParams {
  q: string;
  page: number;
}

export type RawParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0] : value) ?? "";

export function toListParams(raw: RawParams): ListParams {
  const page = first(raw.page);
  // [...text] counts whole characters; NUL is the only one Postgres refuses.
  const q = [...first(raw.q).replaceAll("\0", "").trim()].slice(0, MAX_SEARCH_LENGTH).join("");
  return { q, page: /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1 };
}

/** What `toListParams` reads, without what is already so by default. */
export function listQuery({ q, page }: ListParams): Record<string, string> {
  return { ...(q !== "" && { q }), ...(page > 1 && { page: String(page) }) };
}

export function listHref(path: PagePath, params: ListParams): string {
  const query = new URLSearchParams(listQuery(params));
  return query.size > 0 ? `${path}?${query}` : path;
}
