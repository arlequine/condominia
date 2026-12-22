// The catalog is not optional (ADR-0015): screens use the components of src/ui/, and colors come from the tokens
// of src/ui/global.scss. An agent copies what it sees in the repo: one loose button becomes the next example.
//
// It reads text, so it does not see a color built in parts.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { describe, test } from "vitest";

const SRC = import.meta.dirname;

/** Without comments, which may name what the code must not use. The (^|\s) leaves alone the // of a URL. */
const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

/** The hidden input is the exception: nobody sees it. */
function ownPieces(code: string): string[] {
  const tags = withoutComments(code).match(/<(?:button|input|select|textarea|label|table)\b(?:=>|[^>])*>/g) ?? [];
  const imports = withoutComments(code).match(/from "reka-ui(?:\/[^"]+)?"/g) ?? [];
  return [...tags.filter((tag) => !/^<input\b[^>]*\btype="hidden"/.test(tag)), ...imports];
}

const NAMES =
  "white|black|gr[ae]y|silver|red|maroon|orange|yellow|gold|olive|lime|green|teal|aqua|cyan|blue|navy|indigo|violet|purple|magenta|fuchsia|pink|brown";
const COLORS = new RegExp(
  [
    `(?<=[:,(]\\s*(?:[^;{}]*\\s)?)(?:dark|light)?(?:${NAMES})(?=\\s*[;,)}]|\\s+\\d|$)`, // color: red
    `#(?:[\\da-f]{8}|[\\da-f]{6}|[\\da-f]{3,4})(?![\\w-])`, // #009dae
    `(?<![\\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\\(`, // rgb(…)
  ].join("|"),
  "gi",
);

const looseColors = (code: string): string[] => withoutComments(code).match(COLORS) ?? [];

/** Styles of a component that would reach the others. */
const leakingStyles = (code: string): string[] => (code.match(/<style\b[^>]*>/g) ?? []).filter((tag) => tag !== '<style module lang="scss">');

function filesUnder(folder: string, extension: string): string[] {
  return readdirSync(join(SRC, folder), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => join(entry.parentPath, entry.name));
}

/** "client/chat.vue: <button>", one per problem. */
function problemsIn(files: string[], find: (code: string) => string[]): string[] {
  return files.flatMap((file) => find(readFileSync(file, "utf8")).map((problem) => `${relative(SRC, file)}: ${problem}`));
}

describe("the code follows the design system", () => {
  const screens = filesUnder("client", ".vue");
  const components = filesUnder("ui", ".vue");
  const stories = [...filesUnder("client", ".stories.ts"), ...filesUnder("ui", ".stories.ts")];

  test("there are screens, components and stories to look at", () => {
    for (const files of [screens, components, stories]) assert.ok(files.length > 0);
  });

  test("screens use the catalog (src/ui/) instead of their own pieces", () => {
    assert.deepEqual(problemsIn(screens, ownPieces), []);
  });

  test("colors come from the tokens (src/ui/global.scss)", () => {
    assert.deepEqual(problemsIn([...screens, ...components, ...stories, join(SRC, "ui/_mixins.scss")], looseColors), []);
  });

  test("the styles of a component are only its own", () => {
    assert.deepEqual(problemsIn([...screens, ...components], leakingStyles), []);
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
    ['<button\n  @click="() => save()"\n  class="x"\n>', 1],
    ["<select name='a' /><table>", 2],
    ['import { DialogRoot } from "reka-ui"', 1],
    ['import { useId } from "reka-ui/namespaced"', 1],
    ['<input type="text" />', 1],
    ['<input name="a" type="hidden" :value="b" />', 0],
    ["<Button>Entrar</Button><Table /><Label />", 0],
    ["// a <select> ignores its value", 0],
    ["<!-- a <button> -->", 0],
  ])("own pieces: %s", (code, expected) => {
    assert.equal(ownPieces(code).length, expected);
  });

  test.each([
    ["color: red;", 1],
    ["border: 1px solid black;", 1],
    ["border: solid WHITE 1px;", 1],
    ["background: linear-gradient(darkblue, var(--card));", 1],
    ["background: #009dae; color: #FFF", 2],
    [`:style="{ color: 'rgb(0 0 0)' }"`, 1],
    ["color: rgb(0 0 0 / 50%); fill: oklch(0.5 0.1 200);", 2],
    ["color: var(--primary); border-color: transparent;", 0],
    ["background: color-mix(in oklab, var(--primary) 90%, transparent);", 0],
    ["white-space: nowrap; color: CanvasText;", 0],
    ['href="#main"', 0],
    ["// color: red is wrong", 0],
    ["/* color: red; */", 0],
  ])("loose colors: %s", (code, expected) => {
    assert.equal(looseColors(code).length, expected);
  });

  test.each([
    ['<style module lang="scss">', 0],
    ["<style>", 1],
    ['<style scoped lang="scss">', 1],
  ])("leaking styles: %s", (code, expected) => {
    assert.equal(leakingStyles(code).length, expected);
  });
});
