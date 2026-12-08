// Read-only lists for the pages. No filters on purpose: RLS decides what the current user gets, so
// `transact` must come from `asUser`.
import type { Transact } from "../../postgres/database.ts";
import type { SectionLocation, SubdivisionId } from "../types.ts";

export interface SubdivisionListItem {
  id: SubdivisionId;
  name: string;
  section: string;
  residential: string;
}

export interface SectionListItem extends SectionLocation {
  name: string;
  residential: string;
}

export async function listSubdivisions(transact: Transact): Promise<SubdivisionListItem[]> {
  return transact(async (db) => {
    const { rows } = await db.query<SubdivisionListItem>(
      `select d.id, d.name, s.name as section, r.name as residential
       from public.subdivisions d
       join public.sections s on s.id = d.section_id
       join public.residentials r on r.id = s.residential_id
       order by r.name, s.name, d.name`,
    );
    return rows;
  });
}

export async function listSections(transact: Transact): Promise<SectionListItem[]> {
  return transact(async (db) => {
    const { rows } = await db.query<SectionListItem>(
      `select s.id as "sectionId", r.id as "residentialId", s.name, r.name as residential
       from public.sections s join public.residentials r on r.id = s.residential_id
       order by r.name, s.name`,
    );
    return rows;
  });
}
