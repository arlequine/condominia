import { describe, expect, test } from "vitest";
import { checkAdr, dependencyChanges, exemptionReason, isAdrFile, mentionsPackage } from "./check.ts";

describe("dependencyChanges", () => {
  test("no change when both package.json files declare the same packages", () => {
    const pkg = { dependencies: { zod: "^4.0.0" }, devDependencies: { vitest: "^5.0.0" } };
    expect(dependencyChanges(pkg, pkg)).toEqual([]);
  });

  test("an added package is a change, in its section", () => {
    const base = { dependencies: { zod: "^4.0.0" } };
    const head = { dependencies: { zod: "^4.0.0", parse5: "^8.0.0" } };
    expect(dependencyChanges(base, head)).toEqual([{ name: "parse5", kind: "added", section: "dependencies" }]);
  });

  test("a removed package is a change", () => {
    const base = { devDependencies: { vitest: "^5.0.0", mocha: "^10.0.0" } };
    const head = { devDependencies: { vitest: "^5.0.0" } };
    expect(dependencyChanges(base, head)).toEqual([{ name: "mocha", kind: "removed", section: "devDependencies" }]);
  });

  test("a version bump is not a change: updating is not a decision", () => {
    const base = { dependencies: { zod: "^4.0.0" } };
    const head = { dependencies: { zod: "^4.6.7" } };
    expect(dependencyChanges(base, head)).toEqual([]);
  });

  test("moving a package between sections counts in both", () => {
    const base = { devDependencies: { zod: "^4.0.0" } };
    const head = { dependencies: { zod: "^4.0.0" } };
    expect(dependencyChanges(base, head)).toEqual([
      { name: "zod", kind: "added", section: "dependencies" },
      { name: "zod", kind: "removed", section: "devDependencies" },
    ]);
  });

  test("a missing base (new package.json) counts every package as added", () => {
    expect(dependencyChanges(undefined, { dependencies: { zod: "^4.0.0" } })).toEqual([
      { name: "zod", kind: "added", section: "dependencies" },
    ]);
  });

  test("fields that are not objects are treated as empty", () => {
    expect(dependencyChanges({ dependencies: "zod" }, { dependencies: null })).toEqual([]);
  });

  test("a package.json that is not an object is treated as empty", () => {
    expect(dependencyChanges(null, { dependencies: { zod: "1" } })).toEqual([
      { name: "zod", kind: "added", section: "dependencies" },
    ]);
  });

  test("changes are sorted by section and name, so the output is stable", () => {
    const head = { devDependencies: { b: "1", a: "1" }, dependencies: { z: "1" } };
    expect(dependencyChanges({}, head).map((change) => `${change.section}:${change.name}`)).toEqual([
      "dependencies:z",
      "devDependencies:a",
      "devDependencies:b",
    ]);
  });
});

describe("exemptionReason", () => {
  test("reads the reason after 'Sin ADR:' at the start of a line", () => {
    expect(exemptionReason("## Qué cambia\nAlgo.\n\nSin ADR: dependencia de desarrollo para un spike\n")).toBe(
      "dependencia de desarrollo para un spike",
    );
  });

  test("is case-insensitive and trims the reason", () => {
    expect(exemptionReason("sin adr:   solo tipos   ")).toBe("solo tipos");
  });

  test("works with Windows line endings", () => {
    expect(exemptionReason("x\r\nSin ADR: solo tipos\r\ny")).toBe("solo tipos");
  });

  test("an empty reason is no exemption", () => {
    expect(exemptionReason("Sin ADR:   \n")).toBeUndefined();
  });

  test("the template placeholder is no exemption", () => {
    expect(exemptionReason("Sin ADR: <motivo>")).toBeUndefined();
  });

  test("a reason that only contains angle brackets somewhere is still a reason", () => {
    expect(exemptionReason("Sin ADR: <motivo> spike de un día")).toBe("<motivo> spike de un día");
    expect(exemptionReason("Sin ADR: ver <https://example.com>")).toBe("ver <https://example.com>");
  });

  test("the line must start with 'Sin ADR:': a quote or a comment does not count", () => {
    expect(exemptionReason("> Sin ADR: citado\n<!-- Sin ADR: comentado -->\n")).toBeUndefined();
  });

  test("no line, no exemption", () => {
    expect(exemptionReason("")).toBeUndefined();
  });
});

describe("isAdrFile", () => {
  test("a numbered Markdown file directly under docs/adr/ is an ADR", () => {
    expect(isAdrFile("docs/adr/0007-guardarrailes-ci.md")).toBe(true);
  });

  test("the index, the template and look-alikes are not ADRs", () => {
    for (const path of [
      "docs/adr/README.md",
      "docs/adr/plantilla.md",
      "docs/adr/0007-x.txt",
      "docs/adr/0007-x.md.orig",
      "docs/adr/old/0001-x.md",
      "vendor/docs/adr/0007-x.md",
    ]) {
      expect(isAdrFile(path), path).toBe(false);
    }
  });
});

describe("mentionsPackage", () => {
  test("finds the package name as a word, in prose or in code", () => {
    expect(mentionsPackage("Usamos parse5 para leer HTML.", "parse5")).toBe(true);
    expect(mentionsPackage("Se elige `zod`.", "zod")).toBe(true);
    expect(mentionsPackage("El SDK (@modelcontextprotocol/sdk) habla JSON-RPC.", "@modelcontextprotocol/sdk")).toBe(true);
  });

  test("a longer name that contains it is not a mention", () => {
    expect(mentionsPackage("Usamos parse5-htmlparser2-tree-adapter.", "parse5")).toBe(false);
    expect(mentionsPackage("Ver zodiac.", "zod")).toBe(false);
    expect(mentionsPackage("Usamos @types/zod.", "zod")).toBe(false);
    expect(mentionsPackage("Usamos my-zod.", "zod")).toBe(false);
    expect(mentionsPackage("Usamos zod.config.", "zod")).toBe(false);
  });

  test("regex characters in the name are literal", () => {
    expect(mentionsPackage("Usamos lodashXmerge.", "lodash.merge")).toBe(false);
    expect(mentionsPackage("Usamos lodash.merge.", "lodash.merge")).toBe(true);
  });
});

describe("checkAdr", () => {
  const base = { dependencies: { zod: "^4.0.0" } };
  const head = { dependencies: { zod: "^4.0.0", parse5: "^8.0.0", "fast-xml-parser": "^5.0.0" } };
  const fastXml = { name: "fast-xml-parser", kind: "added", section: "dependencies" };
  const parse5 = { name: "parse5", kind: "added", section: "dependencies" };
  const adr = (path: string, text: string) => ({ path, text });

  test("without dependency changes no ADR is required", () => {
    expect(checkAdr({ base, head: base, adrs: [], prBody: "" })).toEqual({ kind: "not-required" });
  });

  test("every changed package named in an ADR of the PR satisfies the rule", () => {
    const result = checkAdr({
      base,
      head,
      adrs: [adr("docs/adr/0007-a.md", "Se adopta fast-xml-parser."), adr("docs/adr/0008-b.md", "Se adopta parse5.")],
      prBody: "",
    });
    expect(result).toEqual({ kind: "adr", changes: [fastXml, parse5], adrFiles: ["docs/adr/0007-a.md", "docs/adr/0008-b.md"] });
  });

  test("PR #4: an ADR for the other dependencies does not cover parse5", () => {
    const result = checkAdr({
      base,
      head,
      adrs: [adr("docs/adr/0005-mcp-site-inspector.md", "Leemos el sitemap con fast-xml-parser.")],
      prBody: "",
    });
    expect(result).toEqual({ kind: "missing", changes: [parse5] });
  });

  test("only ADRs that name a changed package are listed", () => {
    const result = checkAdr({
      base,
      head,
      adrs: [adr("docs/adr/0007-a.md", "fast-xml-parser y parse5"), adr("docs/adr/0008-b.md", "otra decisión")],
      prBody: "",
    });
    expect(result).toEqual({ kind: "adr", changes: [fastXml, parse5], adrFiles: ["docs/adr/0007-a.md"] });
  });

  test("a reasoned exemption covers the packages no ADR names", () => {
    const result = checkAdr({
      base,
      head,
      adrs: [adr("docs/adr/0007-a.md", "fast-xml-parser")],
      prBody: "Sin ADR: parse5 es un parser estándar, se sustituye sin tocar el dominio",
    });
    expect(result).toEqual({
      kind: "exempted",
      changes: [parse5],
      reason: "parse5 es un parser estándar, se sustituye sin tocar el dominio",
    });
  });

  test("when ADRs cover everything the exemption is not needed", () => {
    const result = checkAdr({ base, head, adrs: [adr("docs/adr/0007-x.md", "fast-xml-parser, parse5")], prBody: "Sin ADR: da igual" });
    expect(result.kind).toBe("adr");
  });

  test("dependency changes without ADR or exemption break the rule", () => {
    expect(checkAdr({ base, head, adrs: [], prBody: "Sin ADR:" })).toEqual({ kind: "missing", changes: [fastXml, parse5] });
  });
});
