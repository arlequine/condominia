// How a long text is divided (specs/hu-12-reglamento.md, R-06), beyond what scenario 14 shows.
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { textLength } from "../catalog/normalize.ts";
import { splitIntoChunks } from "./split-into-chunks.ts";

const withoutSpaces = (text: string): string => text.replace(/\s/g, "");

describe("splitIntoChunks", () => {
  test("a text that fits is kept as it is, paragraphs included", () => {
    assert.deepEqual(splitIntoChunks("Uno.\n\nDos."), ["Uno.\n\nDos."]);
  });

  test("paragraphs go together while they fit, counting what separates them", () => {
    const half = "a".repeat(499);
    assert.deepEqual(splitIntoChunks(`${half}\n\n${half}\n\nb`), [`${half}\n\n${half}`, "b"]);
    assert.deepEqual(splitIntoChunks(`${half}a\n\n${half}\n\nb`), [`${half}a`, `${half}\n\nb`]);
  });

  test("a single line break does not end a paragraph, but a line of spaces does", () => {
    const line = "a".repeat(600);
    assert.deepEqual(splitIntoChunks(`${line}\n  \n${line}`), [line, line]);
    const sentence = `${"b".repeat(598)}.`;
    assert.deepEqual(splitIntoChunks(`x\n${sentence} ${sentence}`), [`x\n${sentence}`, sentence]);
  });

  test.each([".", "!", "?", "…"])("a paragraph that does not fit is divided after each %s", (mark) => {
    const sentence = `${"a b ".repeat(149)}fin${mark}`;
    assert.deepEqual(splitIntoChunks(`${sentence} ${sentence}`), [sentence, sentence]);
  });

  test("the dot inside a number or an hour does not end a sentence", () => {
    const text = `${"a".repeat(498)} 23.00 ${"b".repeat(600)}`;
    assert.deepEqual(splitIntoChunks(text), [`${"a".repeat(498)} 23.00`, "b".repeat(600)]);
  });

  test("a sentence that does not fit is divided by words, and a word by characters", () => {
    assert.deepEqual(splitIntoChunks("palabra ".repeat(200).trim()).map(textLength), [999, 599]);
    assert.deepEqual(splitIntoChunks("a".repeat(2001)).map(textLength), [1000, 1000, 1]);
  });

  test("only the part that does not fit is divided further", () => {
    const long = "palabra ".repeat(150).trim();
    assert.deepEqual(
      splitIntoChunks(`Antes.\n\n${long}\n\nDespués.`).map((c) => c.slice(0, 8)),
      ["Antes.", "palabra ", "palabra ", "Después."],
    );
  });

  test("characters are counted as people do, not as UTF-16 does", () => {
    assert.equal(splitIntoChunks("🏠".repeat(1000)).length, 1);
    assert.deepEqual(splitIntoChunks("🏠".repeat(1001)), ["🏠".repeat(1000), "🏠"]);
  });

  test("whatever the shape, nothing is lost, repeated or too long", () => {
    for (let words = 1; words < 40; words++) {
      const sentence = `${"palabra ".repeat(words * 7).trim()}.`;
      const text = [sentence, `${sentence} ${sentence}`, "x".repeat(words * 60), sentence].join("\n\n");
      const chunks = splitIntoChunks(text);
      assert.equal(withoutSpaces(chunks.join("")), withoutSpaces(text));
      for (const chunk of chunks) {
        assert.ok(textLength(chunk) >= 1 && textLength(chunk) <= 1000);
        assert.equal(chunk, chunk.trim());
      }
    }
  });
});
