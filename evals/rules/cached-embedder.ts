// The vectors of made-up texts, kept on disk between runs: without a payment method Voyage allows 3 requests per minute,
// and an evaluation asks for the same ones every time. Only for evals/: the application never keeps a question.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ok } from "../../src/catalog/types.ts";
import type { Embedder, EmbeddingKind } from "../../src/rules/ports.ts";

interface Options {
  file?: string;
  pauseMs?: number;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
}

const FILE = join(import.meta.dirname, ".cache", "voyage-4.json"); // another model, another file

export function cachedEmbedder(
  provider: Embedder,
  { file = FILE, pauseMs = 21_000, now = Date.now, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }: Options = {},
): Embedder {
  const vectors = new Map<string, number[]>(existsSync(file) ? Object.entries(JSON.parse(readFileSync(file, "utf8"))) : []);
  let next = 0; // when the provider can be called again
  return {
    async embed(texts, kind) {
      const missing = [...new Set(texts.filter((text) => !vectors.has(keyOf(text, kind))))];
      if (missing.length > 0) {
        if (now() < next) await wait(next - now());
        next = now() + pauseMs;
        const result = await provider.embed(missing, kind);
        if (!result.ok) return result;
        missing.forEach((text, i) => vectors.set(keyOf(text, kind), result.value[i]!));
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify(Object.fromEntries(vectors)));
      }
      return ok(texts.map((text) => vectors.get(keyOf(text, kind))!));
    },
  };
}

const keyOf = (text: string, kind: EmbeddingKind) => createHash("sha256").update(`${kind}\n${text}`).digest("hex");
