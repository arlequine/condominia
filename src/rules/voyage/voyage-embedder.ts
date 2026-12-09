// Voyage AI adapter for the Embedder port (ADR-0017).
import { z } from "zod";
import { err, ok } from "../../catalog/types.ts";
import type { Result } from "../../catalog/types.ts";
import type { Embedder, EmbedderError, EmbeddingKind } from "../ports.ts";

const URL = "https://api.voyageai.com/v1/embeddings";
const MODEL = "voyage-4";
const DIMENSIONS = 1024; // the same as the column: supabase/migrations/*_rules.sql
const TIMEOUTS: Record<EmbeddingKind, number> = { document: 30_000, query: 5_000 }; // R-04, R-10

const answerSchema = z.object({
  data: z.array(z.object({ index: z.number(), embedding: z.array(z.number()).length(DIMENSIONS) })),
});

interface Options {
  apiKey: string;
  fetch?: typeof globalThis.fetch;
  reportError?: (message: string) => void;
  timeouts?: Record<EmbeddingKind, number>;
}

export class VoyageEmbedder implements Embedder {
  private readonly options: Required<Options>;
  constructor(options: Options) {
    this.options = { fetch: globalThis.fetch, reportError: console.error, timeouts: TIMEOUTS, ...options };
  }

  async embed(texts: string[], kind: EmbeddingKind): Promise<Result<number[][], EmbedderError>> {
    try {
      return ok(await this.request(texts, kind));
    } catch (error) {
      // Not the whole error: it could carry the key or what someone asked (R-11).
      this.options.reportError(`Voyage: ${error instanceof VoyageError ? error.message : (error as Error).name}`);
      return err({ type: "UNAVAILABLE" });
    }
  }

  private async request(texts: string[], kind: EmbeddingKind): Promise<number[][]> {
    const { apiKey, fetch, timeouts } = this.options;
    const response = await fetch(URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, input: texts, input_type: kind, output_dimension: DIMENSIONS }),
      signal: AbortSignal.timeout(timeouts[kind]),
    });
    if (!response.ok) throw new VoyageError(`HTTP ${response.status}`);
    const { data } = answerSchema.parse(await response.json());
    const sorted = data.toSorted((a, b) => a.index - b.index);
    if (sorted.length !== texts.length || sorted.some((item, i) => item.index !== i)) throw new VoyageError("incomplete answer");
    return sorted.map((item) => item.embedding);
  }
}

/** Its message is safe to show: it is always ours. */
class VoyageError extends Error {}
