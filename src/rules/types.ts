// Domain types for HU-12 (spec §5). Terms follow the spec glossary (§2).
import type { AuditEntryId, SubdivisionId, UserId } from "../catalog/types.ts";

export type RuleArticleId = string & { readonly __brand: "RuleArticleId" };

export type RulebookId = string & { readonly __brand: "RulebookId" };

export interface Rulebook {
  id: RulebookId;
  subdivisionId: SubdivisionId;
  name: string;
  normalizedName: string; // for comparison (R-14)
}

export interface RuleArticle {
  id: RuleArticleId;
  rulebookId: RulebookId;
  subdivisionId: SubdivisionId; // that of its rulebook
  title: string;
  normalizedTitle: string; // for comparison (R-01)
  body: string;
  version: number; // 1, and one more with each edit (R-17)
  status: "pending" | "indexed" | "withdrawn"; // searches only find the indexed ones (R-04, R-18)
}

/** A part of an article that is searched on its own (R-06). */
export interface RuleChunk {
  content: string;
  embedding: number[];
}

/** A chunk found by a search. */
export interface RuleMatch {
  articleId: RuleArticleId;
  title: string;
  rulebook: string;
  subdivision: string;
  text: string;
  similarity: number; // cosine: the higher, the closer in meaning
}

/** It never keeps the text of an article (R-03). */
export type RuleAuditEntry = {
  id: AuditEntryId;
  actorId: UserId;
  occurredAt: Date;
  subdivisionId: SubdivisionId;
} & ({ action: "RULEBOOK_CREATED"; name: string } | { action: "RULE_ARTICLE_PUBLISHED" | "RULE_ARTICLE_EDITED" | "RULE_ARTICLE_WITHDRAWN"; title: string });
