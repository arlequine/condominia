// Lint (Oxlint) and format (Oxfmt), with `vp` (ADR-0021). The web still compiles with Next.js, and the tests have their
// own vitest.config.ts.
import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    // The width the code already had: the first format changed as little as possible.
    printWidth: 160,
    // Prose, and what other tools write.
    ignorePatterns: ["**/*.md", "**/*.yml", "**/*.yaml", "**/*.json", "**/*.jsonc", "**/*.css"],
  },
  lint: {
    plugins: ["typescript", "unicorn", "oxc", "vitest", "import", "promise"],
    // Only what is wrong, not what is a matter of style: a warning nobody fixes hides the next one.
    categories: { correctness: "error" },
    // The types themselves are checked by `pnpm run typecheck`.
    options: { typeAware: true },
    rules: {
      // `{ id: _, ...rest }` leaves a field out.
      "eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
      // Lengths are counted in code points on purpose (HU-01 R-04): that is what spreading a string does.
      "typescript/no-misused-spread": "off",
      // `void event` says a value is ignored on purpose.
      "typescript/no-meaningless-void-operator": "off",
      // It distrusts any `unknown` turned into text, which is what error messages do.
      "typescript/no-base-to-string": "off",
      // Colors are taken out of the output of other programs.
      "eslint/no-control-regex": "off",
      // expect(value, message).
      "vitest/valid-expect": ["error", { maxArgs: 2 }],
    },
    overrides: [
      {
        files: ["**/*.test.ts", "**/*.contract.ts"],
        rules: {
          // The contracts hand out functions of an object that do not use `this`.
          "typescript/unbound-method": "off",
          // The contracts take their name as a parameter.
          "vitest/valid-title": "off",
          // Lists of names, where the default order is enough.
          "typescript/require-array-sort-compare": "off",
          // rowsOf fails if there are no rows.
          "vitest/expect-expect": ["error", { assertFunctionNames: ["expect", "expect.**", "assert", "assert.**", "rowsOf"] }],
        },
      },
    ],
  },
});
