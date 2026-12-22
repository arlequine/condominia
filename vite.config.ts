// The web (Vite), lint (Oxlint) and format (Oxfmt), with `vp` (ADR-0021). The tests have their own vitest.config.ts.
import { existsSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { getRequestListener } from "@hono/node-server";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite-plus";
import type { Plugin } from "vite-plus";

/** In development, one server for both: the API answers from here, and changes without restarting. */
const apiInDevelopment: Plugin = {
  name: "api-in-development",
  configureServer(server) {
    if (existsSync(".env.local")) process.loadEnvFile(".env.local");
    const answer = async (request: IncomingMessage, response: ServerResponse) => {
      const { api } = await server.ssrLoadModule("/src/server/api.ts");
      await getRequestListener(api.fetch)(request, response);
    };
    server.middlewares.use(async (request, response, next) => {
      if (!request.url?.startsWith("/v1/")) return next();
      try {
        await answer(request, response);
      } catch (error) {
        next(error);
      }
    });
  },
};

/** The lint sees what a file of src/client/ imports; this, also what those import. What gets in is public (ADR-0031). */
const onlyForTheServer = /\/src\/(?:api|server|postgres)\/|\/postgres\/[^/]+\.ts$|\/node_modules\/(?:pg|drizzle-orm|better-auth|langchain|@langchain)\//;
const nothingOfTheServer: Plugin = {
  name: "nothing-of-the-server",
  apply: "build",
  transform(_, id) {
    if (onlyForTheServer.test(id)) this.error(`El navegador recibiría código del servidor: ${id}`);
  },
};

export default defineConfig({
  plugins: [vue(), apiInDevelopment, nothingOfTheServer],
  server: { port: 3000, strictPort: true },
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
        files: ["src/client/**", "src/ui/**"],
        excludeFiles: ["**/*.test.ts"],
        rules: {
          "typescript/no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "(?:^|/)(?:api/|server/|postgres/)|^(?:pg|drizzle-orm|better-auth|langchain|@langchain)(?:/|$)",
                  allowTypeImports: true,
                  message: "Es código del servidor: el navegador solo puede importar sus tipos (ADR-0031).",
                },
              ],
            },
          ],
        },
      },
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
