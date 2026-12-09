// Stands for the embeddings provider in tests. Its vectors say nothing about meaning: that is measured with the real one.
import { err, ok } from "../../catalog/types.ts";
import type { Result } from "../../catalog/types.ts";
import type { Embedder, EmbedderError, EmbeddingKind } from "../ports.ts";

export class FakeEmbedder implements Embedder {
  readonly calls: { texts: string[]; kind: EmbeddingKind }[] = [];
  /** The vectors of the texts whose meaning matters to a test. */
  readonly vectors = new Map<string, number[]>();
  private successesLeft = Infinity;

  /** Different texts almost always have different vectors. */
  static vectorOf(text: string): number[] {
    return [text.length, text.codePointAt(0) ?? 0, text.codePointAt(text.length - 1) ?? 0];
  }

  failAfter(successes: number): void {
    this.successesLeft = successes;
  }

  recover(): void {
    this.successesLeft = Infinity;
  }

  async embed(texts: string[], kind: EmbeddingKind): Promise<Result<number[][], EmbedderError>> {
    this.calls.push({ texts, kind });
    if (this.successesLeft <= 0) return err({ type: "UNAVAILABLE" });
    this.successesLeft--;
    return ok(texts.map((text) => this.vectors.get(text) ?? FakeEmbedder.vectorOf(text)));
  }
}
