// Ports the use cases need from the outside (spec HU-12 §5).
import type { Clock } from "../catalog/ports.ts";
import type { AuditEntryId, Result, SubdivisionId, SubdivisionLocation } from "../catalog/types.ts";
import type { RuleArticle, RuleArticleId, RuleAuditEntry, Rulebook, RulebookId, RuleChunk, RuleMatch } from "./types.ts";

export interface SubdivisionLookup {
  findSubdivision(id: SubdivisionId): Promise<SubdivisionLocation | null>;
}

export interface RulebookRepository extends SubdivisionLookup {
  findRulebook(id: RulebookId): Promise<Rulebook | null>;
  findRulebookByName(subdivisionId: SubdivisionId, normalizedName: string): Promise<Rulebook | null>;
  /** Atomic with its audit entry (R-03). On a repeated name (R-14) returns a conflict and saves nothing. */
  saveRulebook(rulebook: Rulebook, audit: RuleAuditEntry): Promise<Result<void, { conflict: true }>>;
}

// For the repository, a withdrawn article is as if it did not exist (R-18).
export interface RuleArticleRepository extends SubdivisionLookup {
  findArticle(id: RuleArticleId): Promise<RuleArticle | null>;
  findByNormalizedTitle(rulebookId: RulebookId, normalizedTitle: string): Promise<RuleArticle | null>;
  /** Atomic with its audit entry (R-03). On a repeated title (R-01) returns a conflict and saves nothing. */
  save(article: RuleArticle, audit: RuleAuditEntry): Promise<Result<void, { conflict: true }>>;
  /**
   * Replaces the previous version of the article and removes its chunks, atomically and with the audit entry (R-03,
   * R-16). If the previous version is not the current one (R-17) or the title is repeated (R-01), changes nothing.
   */
  saveEdit(article: RuleArticle, audit: RuleAuditEntry): Promise<Result<void, { conflict: "version" | "title" }>>;
  /** Withdraws the article and removes its chunks, in the same way. */
  saveWithdrawal(id: RuleArticleId, version: number, audit: RuleAuditEntry): Promise<Result<void, { conflict: "version" }>>;
  findPending(): Promise<RuleArticle[]>;
  /**
   * Saves every chunk, in order, and marks the article as indexed: all or nothing. If it already was, or the chunks
   * are of a version that is no longer the current one, changes nothing (R-05).
   */
  saveChunks(id: RuleArticleId, version: number, chunks: RuleChunk[]): Promise<void>;
}

export interface RuleSearch {
  /** The chunks visible to the user the repository acts for, the closest first (R-07, R-08). */
  findClosest(embedding: number[], options: { minSimilarity: number; limit: number }): Promise<RuleMatch[]>;
}

/** The provider treats what is searched and what is asked differently, to bring each question closer to its answer. */
export type EmbeddingKind = "document" | "query";

export interface EmbedderError {
  type: "UNAVAILABLE";
}

export interface Embedder {
  /** One vector per text, in the same order. */
  embed(texts: string[], kind: EmbeddingKind): Promise<Result<number[][], EmbedderError>>;
}

export interface RuleIdGenerator {
  newRulebookId(): RulebookId;
  newRuleArticleId(): RuleArticleId;
  newAuditEntryId(): AuditEntryId;
}

export interface IndexDeps {
  repo: RuleArticleRepository;
  embedder: Embedder;
}

export interface CreateRulebookDeps {
  repo: RulebookRepository;
  ids: RuleIdGenerator;
  clock: Clock;
}

export interface ChangeArticleDeps {
  repo: RuleArticleRepository;
  ids: Pick<RuleIdGenerator, "newAuditEntryId">;
  clock: Clock;
}

export interface PublishArticleDeps {
  repo: RulebookRepository & RuleArticleRepository;
  ids: RuleIdGenerator;
  clock: Clock;
}
