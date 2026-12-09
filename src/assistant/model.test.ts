// The model comes from the configuration (specs/asistente-reglamento.md, B-11).
import assert from "node:assert/strict";
import { ChatAnthropic } from "@langchain/anthropic";
import { beforeEach, test, vi } from "vitest";
import { modelFromConfig } from "./model.ts";

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "not-a-real-key"); // nothing is called: only built
  return () => vi.unstubAllEnvs();
});

test("the model is the one ASSISTANT_MODEL names", async () => {
  for (const name of ["claude-sonnet-5-5", "claude-haiku-5-5"]) {
    const model = await modelFromConfig(`anthropic:${name}`);
    assert.ok(model instanceof ChatAnthropic);
    assert.equal(model.model, name);
  }
});

test("without a valid configuration there is no model", async () => {
  for (const spec of [undefined, "", "claude-sonnet-5-5", "anthropic:", ":claude", " anthropic:claude", "anthropic:claude\nx"]) {
    await assert.rejects(modelFromConfig(spec), { message: "ASSISTANT_MODEL debe tener la forma proveedor:modelo" }, String(spec));
  }
  // A provider whose package is not installed, even with a name another one would recognize.
  await assert.rejects(modelFromConfig("mistralai:mistral-large"));
  await assert.rejects(modelFromConfig("openai:claude-sonnet-5-5"));
  // Without its key: before the first question, not during it.
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  await assert.rejects(modelFromConfig("anthropic:claude-sonnet-5-5"), /API key/);
});
