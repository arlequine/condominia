// Read-only lists for the pages. No filters on purpose: RLS decides what the current user gets, so
// `transact` must come from `asUser`.
import { eq } from "drizzle-orm";
import type { Transact } from "../../postgres/database.ts";
import { residentials, sections, subdivisions } from "../../postgres/schema.ts";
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
  return transact((db) =>
    db
      .select({ id: subdivisions.id, name: subdivisions.name, section: sections.name, residential: residentials.name })
      .from(subdivisions)
      .innerJoin(sections, eq(sections.id, subdivisions.sectionId))
      .innerJoin(residentials, eq(residentials.id, sections.residentialId))
      .orderBy(residentials.name, sections.name, subdivisions.name),
  );
}

export async function listSections(transact: Transact): Promise<SectionListItem[]> {
  return transact((db) =>
    db
      .select({ sectionId: sections.id, residentialId: residentials.id, name: sections.name, residential: residentials.name })
      .from(sections)
      .innerJoin(residentials, eq(residentials.id, sections.residentialId))
      .orderBy(residentials.name, sections.name),
  );
}
