// Use case: make the published articles searchable (spec HU-12, R-04 to R-06).
import type { Actor } from "../catalog/types.ts";
import { manages } from "./manages.ts";
import type { IndexDeps } from "./ports.ts";
import { splitIntoChunks } from "./split-into-chunks.ts";
import type { RuleArticle } from "./types.ts";

/** Counts only the articles the actor manages. */
export async function indexPendingArticles(cmd: { actor: Actor }, deps: IndexDeps): Promise<{ indexed: number; pending: number }> {
  const articles = await managedPending(cmd.actor, deps);
  for (const [indexed, article] of articles.entries()) {
    // If it failed for one, it would fail for the rest, and each one can take long (R-04).
    if (!(await index(article, deps))) return { indexed, pending: articles.length - indexed };
  }
  return { indexed: articles.length, pending: 0 };
}

async function managedPending(actor: Actor, { repo }: IndexDeps): Promise<RuleArticle[]> {
  if (actor.role !== "admin") return [];
  const managed: RuleArticle[] = [];
  for (const article of await repo.findPending()) {
    if (await manages(actor, article.subdivisionId, repo)) managed.push(article);
  }
  return managed;
}

async function index({ id, version, title, body }: RuleArticle, { repo, embedder }: IndexDeps): Promise<boolean> {
  const contents = splitIntoChunks(body);
  const embeddings = await embedder.embed(
    contents.map((content) => embeddingText(title, content)),
    "document",
  );
  if (!embeddings.ok) return false;
  // The article may have changed while the provider answered: the version tells (R-05).
  await repo.saveChunks(
    id,
    version,
    contents.map((content, i) => ({ content, embedding: embeddings.value[i]! })),
  );
  return true;
}

/** The title gives each chunk the context it lost when cut (R-06). */
export function embeddingText(title: string, content: string): string {
  return `${title}\n\n${content}`;
}
