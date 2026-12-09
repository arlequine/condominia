// Postgres adapter for the catalog ports (spec HU-01 §5.6). Schema: supabase/migrations/.
import { isUuid, violatesUnique } from "../../postgres/database.ts";
import type { Queryable, Transact } from "../../postgres/database.ts";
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
      const { rows } = await db.query<Subdivision>(
        `select id, section_id as "sectionId", name, normalized_name as "normalizedName"
         from public.subdivisions where section_id = $1 and normalized_name = $2`,
        [sectionId, normalizedName],
      );
      return rows[0] ?? null;
    });
  }

  async save(subdivision: Subdivision, audit: AuditEntry): Promise<Result<void, { conflict: true }>> {
    try {
      await this.transact(async (db) => {
        await db.query("insert into public.subdivisions (id, section_id, name, normalized_name) values ($1, $2, $3, $4)", [
          subdivision.id,
          subdivision.sectionId,
          subdivision.name,
          subdivision.normalizedName,
        ]);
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
      const { rows } = await db.query<{ label: string }>(
        "select normalized_label as label from public.units where subdivision_id = $1 and normalized_label = any($2)",
        [id, normalized],
      );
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
export async function selectSection(db: Queryable, id: SectionId): Promise<SectionLocation | null> {
  if (!isUuid(id)) return null;
  const { rows } = await db.query<SectionLocation>(
    `select id as "sectionId", residential_id as "residentialId" from public.sections where id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Shared with the rules adapter. */
export async function selectSubdivision(db: Queryable, id: SubdivisionId): Promise<SubdivisionLocation | null> {
  if (!isUuid(id)) return null;
  const { rows } = await db.query<SubdivisionLocation>(
    `select d.id as "subdivisionId", s.id as "sectionId", s.residential_id as "residentialId"
     from public.subdivisions d join public.sections s on s.id = d.section_id
     where d.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

async function insertUnits(db: Queryable, units: Unit[]): Promise<void> {
  // Always in the same order: two batches that lock the same labels in opposite orders would deadlock,
  // and the loser would get a failure instead of its conflicts (R-12).
  const sorted = units.toSorted((a, b) => (a.normalizedLabel < b.normalizedLabel ? -1 : 1));
  await db.query(
    `insert into public.units (id, subdivision_id, label, normalized_label)
     select * from unnest($1::uuid[], $2::uuid[], $3::text[], $4::text[])`,
    [sorted.map((u) => u.id), sorted.map((u) => u.subdivisionId), sorted.map((u) => u.label), sorted.map((u) => u.normalizedLabel)],
  );
}

async function insertAudit(db: Queryable, audit: AuditEntry): Promise<void> {
  const [sectionId, details] =
    audit.action === "SUBDIVISION_CREATED" ? [audit.sectionId, { name: audit.name }] : [null, { labels: audit.labels }];
  await db.query(
    `insert into public.audit_entries (id, actor_id, occurred_at, action, section_id, subdivision_id, details)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [audit.id, audit.actorId, audit.occurredAt, audit.action, sectionId, audit.subdivisionId, details],
  );
}
