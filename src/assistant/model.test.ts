// The model comes from the configuration (specs/asistente-reglamento.md, B-11).
import assert from "node:assert/strict";
import { ChatAnthropic } from "@langchain/anthropic";
import { ChatXAI } from "@langchain/xai";
import { beforeEach, test, vi } from "vitest";
import { modelFromConfig } from "./model.ts";

beforeEach(() => {
  // Nothing is called: only built.
  vi.stubEnv("ANTHROPIC_API_KEY", "not-a-real-key");
  vi.stubEnv("XAI_API_KEY", "not-a-real-key");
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
});

test("without a valid configuration there is no model", async () => {
  for (const spec of [undefined, "", "claude-sonnet-5-5", "anthropic:", ":claude", " anthropic:claude", "anthropic:claude\nx"]) {
    await assert.rejects(modelFromConfig(spec), { message: "ASSISTANT_MODEL debe tener la forma proveedor:modelo" }, String(spec));
  }
  // A provider whose package is not installed, even with a name another one would recognize.
  await assert.rejects(modelFromConfig("mistralai:mistral-large"));
  await assert.rejects(modelFromConfig("cohere:claude-sonnet-5-5"));
  // Without its key: before the first question, not during it.
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  await assert.rejects(modelFromConfig("anthropic:claude-sonnet-5-5"), /API key/);
});
