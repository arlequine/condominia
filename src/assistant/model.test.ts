// The model comes from the configuration (specs/asistente-reglamento.md, B-11).
import assert from "node:assert/strict";
import { ChatAnthropic } from "@langchain/anthropic";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatOllama } from "@langchain/ollama";
import { ChatXAI } from "@langchain/xai";
import { beforeEach, test, vi } from "vitest";
import { modelFromConfig } from "./model.ts";

beforeEach(() => {
  // Nothing is called: only built.
  vi.stubEnv("ANTHROPIC_API_KEY", "not-a-real-key");
  vi.stubEnv("XAI_API_KEY", "not-a-real-key");
  vi.stubEnv("GOOGLE_API_KEY", "not-a-real-key");
  return () => vi.unstubAllEnvs();
});

test("the model is the one ASSISTANT_MODEL names", async () => {
  for (const name of ["claude-sonnet-5-5", "claude-haiku-5-5"]) {
    const model = await modelFromConfig(`anthropic:${name}`);
    assert.ok(model instanceof ChatAnthropic);
    assert.equal(model.model, name);
  }
});

test("Escenario 13: cambio de modelo", async () => {
  const grok = await modelFromConfig("xai:grok-4.7");
  assert.ok(grok instanceof ChatXAI);
  assert.equal(grok.model, "grok-4.7");
  const gemini = await modelFromConfig("google-genai:gemini-flash-latest");
  assert.ok(gemini instanceof ChatGoogleGenerativeAI);
  assert.equal(gemini.model, "gemini-flash-latest");
  // A local model needs no key.
  vi.unstubAllEnvs();
  const local = await modelFromConfig("ollama:qwen3:4b");
  assert.ok(local instanceof ChatOllama);
  assert.equal(local.model, "qwen3:4b");
});

test("no provider repeats a call on its own (B-23)", async () => {
  for (const spec of ["anthropic:claude-sonnet-5-5", "xai:grok-4.7", "google-genai:gemini-flash-latest", "ollama:qwen3:4b"]) {
    const { caller } = (await modelFromConfig(spec)) as unknown as { caller: { maxRetries: number } };
    assert.equal(caller.maxRetries, 0, spec);
  }
});

test("an error names the variable that is wrong (B-24)", async () => {
  await assert.rejects(modelFromConfig("claude", "ASSISTANT_FALLBACK_MODEL"), { message: "ASSISTANT_FALLBACK_MODEL debe tener la forma proveedor:modelo" });
});

test("without a valid configuration there is no model", async () => {
  for (const spec of [undefined, "", "claude-sonnet-5-5", "anthropic:", ":claude", " anthropic:claude", "anthropic:claude\nx"]) {
    await assert.rejects(modelFromConfig(spec), { message: "ASSISTANT_MODEL debe tener la forma proveedor:modelo" }, String(spec));
  }
  // A provider we do not have, even with a name another one would recognize, or one every object has.
  for (const provider of ["mistralai", "cohere", "constructor"]) {
    await assert.rejects(modelFromConfig(`${provider}:claude-sonnet-5-5`), { message: `ASSISTANT_MODEL nombra un proveedor desconocido: ${provider}` });
  }
  // Without its key: before the first question, not during it.
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  await assert.rejects(modelFromConfig("anthropic:claude-sonnet-5-5"), /API key/);
});
