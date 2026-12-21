// Postgres adapter for the catalog ports (spec HU-01 §5.6). Schema: src/postgres/schema.ts.
import { and, eq, inArray } from "drizzle-orm";
import { isUuid, violatesUnique } from "../../postgres/database.ts";
import type { Database, Transact } from "../../postgres/database.ts";
import { auditEntries, sections, subdivisions, units as unitsTable } from "../../postgres/schema.ts";
import type { SubdivisionRepository, UnitRepository } from "../ports.ts";
import { err, ok } from "../types.ts";
import type { AuditEntry, Result, SectionId, SectionLocation, Subdivision, SubdivisionId, SubdivisionLocation, Unit } from "../types.ts";

export class PostgresCatalog implements SubdivisionRepository, UnitRepository {
  private readonly transact: Transact;
  constructor(transact: Transact) {
    this.transact = transact;
  }

  // --- SubdivisionRepository ---

  async findSection(id: SectionId): Promise<SectionLocation | null> {
    return this.transact((db) => selectSection(db, id));
  }

  async findByNormalizedName(sectionId: SectionId, normalizedName: string): Promise<Subdivision | null> {
    return this.transact(async (db) => {
      const [subdivision] = await db
        .select()
        .from(subdivisions)
        .where(and(eq(subdivisions.sectionId, sectionId), eq(subdivisions.normalizedName, normalizedName)));
      return subdivision ?? null;
    });
  }

  async save(subdivision: Subdivision, audit: AuditEntry): Promise<Result<void, { conflict: true }>> {
    try {
      await this.transact(async (db) => {
        await db.insert(subdivisions).values(subdivision);
        await insertAudit(db, audit);
      });
      return ok(undefined);
    } catch (error) {
      if (violatesUnique(error, "subdivisions_section_id_normalized_name_key")) return err({ conflict: true });
      throw error;
    }
  }

  // --- UnitRepository ---

  async findSubdivision(id: SubdivisionId): Promise<SubdivisionLocation | null> {
    return this.transact((db) => selectSubdivision(db, id));
  }

  async findExistingNormalizedLabels(id: SubdivisionId, normalized: string[]): Promise<Set<string>> {
    return this.transact(async (db) => {
      const rows = await db
        .select({ label: unitsTable.normalizedLabel })
        .from(unitsTable)
        .where(and(eq(unitsTable.subdivisionId, id), inArray(unitsTable.normalizedLabel, normalized)));
      return new Set(rows.map((row) => row.label));
    });
  }

  async saveBatch(units: Unit[], audit: AuditEntry): Promise<Result<void, { conflicts: string[] }>> {
    try {
      await this.transact(async (db) => {
        await insertUnits(db, units);
        await insertAudit(db, audit);
      });
      return ok(undefined);
    } catch (error) {
      if (!violatesUnique(error, "units_subdivision_id_normalized_label_key")) throw error;
      const conflicts = await this.storedLabels(units);
      // Nothing stored clashes: the batch repeats a label, which the domain rejects before getting here.
      if (conflicts.length === 0) throw error;
      return err({ conflicts });
    }
  }

  /** Postgres reports only the first duplicate; the port asks for all of them, in batch order. */
  private async storedLabels(units: Unit[]): Promise<string[]> {
    const labels = units.map((unit) => unit.normalizedLabel);
    const stored = await this.findExistingNormalizedLabels(units[0]!.subdivisionId, labels);
    return labels.filter((label) => stored.has(label));
  }
}

/** Shared with the accounts adapter: both ports look sections up. */
export async function selectSection(db: Database, id: SectionId): Promise<SectionLocation | null> {
  if (!isUuid(id)) return null;
  const [section] = await db.select({ sectionId: sections.id, residentialId: sections.residentialId }).from(sections).where(eq(sections.id, id));
  return section ?? null;
}

/** Shared with the rules adapter. */
export async function selectSubdivision(db: Database, id: SubdivisionId): Promise<SubdivisionLocation | null> {
  if (!isUuid(id)) return null;
  const [subdivision] = await db
    .select({ subdivisionId: subdivisions.id, sectionId: sections.id, residentialId: sections.residentialId })
    .from(subdivisions)
    .innerJoin(sections, eq(sections.id, subdivisions.sectionId))
    .where(eq(subdivisions.id, id));
  return subdivision ?? null;
}

async function insertUnits(db: Database, units: Unit[]): Promise<void> {
  // Always in the same order: two batches that lock the same labels in opposite orders would deadlock,
  // and the loser would get a failure instead of its conflicts (R-12).
  const sorted = units.toSorted((a, b) => (a.normalizedLabel < b.normalizedLabel ? -1 : 1));
  await db.insert(unitsTable).values(sorted);
}

async function insertAudit(db: Database, audit: AuditEntry): Promise<void> {
  const { id, actorId, occurredAt, action, subdivisionId } = audit;
  const [sectionId, details] = audit.action === "SUBDIVISION_CREATED" ? [audit.sectionId, { name: audit.name }] : [null, { labels: audit.labels }];
  await db.insert(auditEntries).values({ id, actorId, occurredAt, action, sectionId, subdivisionId, details });
}
