// The catalog is not optional (ADR-0015): screens use the components of src/ui/, and colors come from the tokens
// of src/app/globals.css. An agent copies what it sees in the repo: one loose button becomes the next example.
//
// It reads text, so it does not see a class built in parts ("bg-" + color).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { describe, test } from "vitest";

const SRC = import.meta.dirname;

/** Without comments, which may name what the code must not use. The (^|\s) leaves alone the // of a URL. */
const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

/** The hidden input is the exception: nobody sees it. */
function ownPieces(code: string): string[] {
  const tags = withoutComments(code).match(/<(?:button|input|select|textarea|label|table)\b(?:=>|[^>])*>/g) ?? [];
  const imports = withoutComments(code).match(/from "(?:radix-ui|@radix-ui\/[^"]+)"/g) ?? [];
  return [...tags.filter((tag) => !/^<input\b[^>]*\btype="hidden"/.test(tag)), ...imports];
}

const HUES = "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const PROPERTIES = "bg|text|border(?:-[xytrbles])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|shadow|decoration|accent|caret|divide|placeholder";
const COLORS = new RegExp(
  [
    `(?<![\\w-])(?:${PROPERTIES})-(?:white|black|(?:${HUES})-\\d{2,3})(?![\\w-])`, // bg-red-600
    `#(?:[\\da-f]{8}|[\\da-f]{6}|[\\da-f]{3,4})(?![\\w-])`, // #009dae
    `(?<![\\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\\(`, // rgb(…)
  ].join("|"),
  "gi",
);

const looseColors = (code: string): string[] => withoutComments(code).match(COLORS) ?? [];

function tsxUnder(folder: string): string[] {
  return readdirSync(join(SRC, folder), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".tsx"))
    .map((entry) => join(entry.parentPath, entry.name));
}

const isStory = (file: string) => file.endsWith(".stories.tsx");

/** "app/page.tsx: <button>", one per problem. */
function problemsIn(files: string[], find: (code: string) => string[]): string[] {
  return files.flatMap((file) => find(readFileSync(file, "utf8")).map((problem) => `${relative(SRC, file)}: ${problem}`));
}

describe("the code follows the design system", () => {
  const screens = tsxUnder("app");
  const components = tsxUnder("ui").filter((file) => !isStory(file));
  const stories = [...screens, ...tsxUnder("ui")].filter(isStory);

  test("there are screens, components and stories to look at", () => {
    for (const files of [screens, components, stories]) assert.ok(files.length > 0);
  });

  test("screens use the catalog (src/ui/) instead of their own pieces", () => {
    assert.deepEqual(problemsIn(screens, ownPieces), []);
  });

  test("colors come from the tokens (src/app/globals.css)", () => {
    assert.deepEqual(problemsIn([...screens, ...components, ...stories], looseColors), []);
  });

  test("every component of the catalog is in some story", () => {
    const code = stories.map((file) => readFileSync(file, "utf8")).join("\n");
    assert.deepEqual(
      components.map((file) => basename(file)).filter((name) => !code.includes(`/${name}"`)),
      [],
    );
  });
});

describe("what the rule sees", () => {
  test.each([
    ["<button>Entrar</button>", 1],
    ['<button\n  onClick={() => save()}\n  className="x"\n>', 1],
    ["<select name='a' /><table>", 2],
    ['import { Dialog } from "radix-ui"', 1],
    ['import { Dialog } from "@radix-ui/react-dialog"', 1],
    ['<input type="text" />', 1],
    ['<input name="a" type="hidden" value={b} />', 0],
    ["<Button>Entrar</Button><TableRow /><Label />", 0],
    ["// a <select> ignores its value", 0],
    ["{/* a <button> */}", 0],
  ])("own pieces: %s", (code, expected) => {
    assert.equal(ownPieces(code).length, expected);
  });

  test.each([
    ["bg-red-600", 1],
    ["hover:bg-white/10", 1],
    ["dark:text-black", 1],
    ["border-t-gray-200", 1],
    ["bg-[#009dae] text-[#FFF]", 2],
    ["style={{ color: 'rgb(0 0 0)' }}", 1],
    ["bg-primary text-sidebar-foreground/10 border-input", 0],
    ["text-sm whitespace-nowrap bg-card", 0],
    ['href="#main"', 0],
    ["// bg-red-600 is wrong", 0],
    ["https://example.com bg-red-600", 1],
  ])("loose colors: %s", (code, expected) => {
    assert.equal(looseColors(code).length, expected);
  });
});
