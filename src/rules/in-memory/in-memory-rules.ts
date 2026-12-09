// In-memory adapters for the ports (spec HU-12 §5). The Postgres one is in ../postgres/.
import { err, ok } from "../../catalog/types.ts";
import type { AuditEntryId, Result, SubdivisionId, SubdivisionLocation } from "../../catalog/types.ts";
import type { RuleArticleRepository, RulebookRepository, RuleIdGenerator, RuleSearch } from "../ports.ts";
import type { RuleArticle, RuleArticleId, RuleAuditEntry, Rulebook, RulebookId, RuleChunk, RuleMatch } from "../types.ts";

/** It has no users: everyone sees everything. Isolation is up to RLS and tested on Postgres. */
export class InMemoryRules implements RulebookRepository, RuleArticleRepository, RuleSearch {
  private readonly names = new Map<SubdivisionId, string>();
  private readonly subdivisions = new Map<SubdivisionId, SubdivisionLocation>();
  private readonly rulebooks: Rulebook[] = [];
  private saved: RuleArticle[] = [];
  private readonly audit: RuleAuditEntry[] = [];
  private readonly chunks = new Map<RuleArticleId, RuleChunk[]>();

  addSubdivision(location: SubdivisionLocation, name: string = location.subdivisionId): void {
    this.names.set(location.subdivisionId, name);
    this.subdivisions.set(location.subdivisionId, location);
  }

  async findSubdivision(id: SubdivisionId): Promise<SubdivisionLocation | null> {
    return this.subdivisions.get(id) ?? null;
  }

  addRulebook(rulebook: Rulebook): void {
    this.rulebooks.push(rulebook);
  }

  async findRulebook(id: RulebookId): Promise<Rulebook | null> {
    return this.rulebooks.find((rulebook) => rulebook.id === id) ?? null;
  }

  async findRulebookByName(subdivisionId: SubdivisionId, normalizedName: string): Promise<Rulebook | null> {
    return this.rulebooksOf(subdivisionId).find((rulebook) => rulebook.normalizedName === normalizedName) ?? null;
  }

  /** A single synchronous step, so it is atomic. */
  async saveRulebook(rulebook: Rulebook, audit: RuleAuditEntry): Promise<Result<void, { conflict: true }>> {
    if (this.rulebooksOf(rulebook.subdivisionId).some((r) => r.normalizedName === rulebook.normalizedName)) return err({ conflict: true });
    this.rulebooks.push(rulebook);
    this.audit.push(audit);
    return ok(undefined);
  }

  async findByNormalizedTitle(rulebookId: RulebookId, normalizedTitle: string): Promise<RuleArticle | null> {
    return this.find(rulebookId, normalizedTitle) ?? null;
  }

  /** A single synchronous step, so it is atomic. */
  async save(article: RuleArticle, audit: RuleAuditEntry): Promise<Result<void, { conflict: true }>> {
    if (this.find(article.rulebookId, article.normalizedTitle)) return err({ conflict: true });
    this.saved.push(article);
    this.audit.push(audit);
    return ok(undefined);
  }

  async findArticle(id: RuleArticleId): Promise<RuleArticle | null> {
    return this.inForce().find((article) => article.id === id) ?? null;
  }

  async saveEdit(article: RuleArticle, audit: RuleAuditEntry): Promise<Result<void, { conflict: "version" | "title" }>> {
    if (!this.isCurrent(article.id, article.version - 1)) return err({ conflict: "version" });
    const sameTitle = this.find(article.rulebookId, article.normalizedTitle);
    if (sameTitle !== undefined && sameTitle.id !== article.id) return err({ conflict: "title" });
    this.replace(article, audit);
    return ok(undefined);
  }

  async saveWithdrawal(id: RuleArticleId, version: number, audit: RuleAuditEntry): Promise<Result<void, { conflict: "version" }>> {
    const article = this.inForce().find((a) => a.id === id);
    if (article === undefined || !this.isCurrent(id, version)) return err({ conflict: "version" });
    this.replace({ ...article, status: "withdrawn" }, audit);
    return ok(undefined);
  }

  async findPending(): Promise<RuleArticle[]> {
    return this.saved.filter((article) => article.status === "pending");
  }

  async saveChunks(id: RuleArticleId, version: number, chunks: RuleChunk[]): Promise<void> {
    if (!this.saved.some((article) => article.id === id && article.version === version && article.status === "pending")) return;
    this.chunks.set(id, chunks);
    this.saved = this.saved.map((article) => (article.id === id ? { ...article, status: "indexed" } : article));
  }

  async findClosest(embedding: number[], options: { minSimilarity: number; limit: number }): Promise<RuleMatch[]> {
    return this.saved
      .flatMap((article) =>
        this.chunksOf(article.id).map((chunk) => ({
          articleId: article.id,
          title: article.title,
          rulebook: this.rulebooks.find((rulebook) => rulebook.id === article.rulebookId)!.name,
          subdivision: this.names.get(article.subdivisionId)!,
          text: chunk.content,
          similarity: cosine(embedding, chunk.embedding),
        })),
      )
      .filter((match) => match.similarity >= options.minSimilarity)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, options.limit);
  }

  // --- Read helpers for tests (not part of the port) ---

  rulebooksOf(subdivisionId: SubdivisionId): Rulebook[] {
    return this.rulebooks.filter((rulebook) => rulebook.subdivisionId === subdivisionId);
  }

  articles(): RuleArticle[] {
    return [...this.saved];
  }

  chunksOf(id: RuleArticleId): RuleChunk[] {
    return this.chunks.get(id) ?? [];
  }

  auditEntries(): RuleAuditEntry[] {
    return [...this.audit];
  }

  private inForce(): RuleArticle[] {
    return this.saved.filter((article) => article.status !== "withdrawn");
  }

  private isCurrent(id: RuleArticleId, version: number): boolean {
    return this.inForce().some((article) => article.id === id && article.version === version);
  }

  private replace(article: RuleArticle, audit: RuleAuditEntry): void {
    this.saved = this.saved.map((a) => (a.id === article.id ? article : a));
    this.chunks.delete(article.id);
    this.audit.push(audit);
  }

  private find(rulebookId: RulebookId, normalizedTitle: string): RuleArticle | undefined {
    return this.inForce().find((a) => a.rulebookId === rulebookId && a.normalizedTitle === normalizedTitle);
  }
}

function cosine(a: number[], b: number[]): number {
  const dot = (x: number[], y: number[]) => x.reduce((sum, value, i) => sum + value * y[i]!, 0);
  return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));
}

/** Predictable ids for tests. */
export class SequentialRuleIds implements RuleIdGenerator {
  private next = 1;
  newRulebookId(): RulebookId {
    return `rulebook-${this.next++}` as RulebookId;
  }
  newRuleArticleId(): RuleArticleId {
    return `article-${this.next++}` as RuleArticleId;
  }
  newAuditEntryId(): AuditEntryId {
    return `audit-${this.next++}` as AuditEntryId;
  }
}
