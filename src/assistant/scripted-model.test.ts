import assert from "node:assert/strict";
import { test } from "vitest";
import { says, ScriptedModel } from "./scripted-model.ts";

test("without anyone streaming, the parts of a reply come joined, and a call without reply fails", async () => {
  const model = new ScriptedModel([says("Hasta ", "las 23:00")]);
  assert.equal((await model.invoke("¿?")).text, "Hasta las 23:00");
  await assert.rejects(model.invoke("¿?"), /no reply for call 2/);
});
