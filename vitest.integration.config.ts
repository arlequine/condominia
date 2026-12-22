// Tests against the local database (pnpm run db:start). Apart from the default suite, which must run
// anywhere, without Docker: it is the one every commit goes through.
//
// They run inside workerd, as the app does: what works in Node may not work there (ADR-0028).
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })],
  test: {
    // The providers of the model also run in Node, but it is here where they used to be missing.
    include: ["src/**/*.integration.test.ts", "src/assistant/model.test.ts"],
    allowOnly: false,
    // One database for all the files.
    fileParallelism: false,
    coverage: {
      enabled: true,
      // The one of V8 needs its inspector, which a Worker does not have.
      provider: "istanbul",
      include: ["src/**/postgres/*.ts", "src/api/api.ts"],
      exclude: ["**/*.test.ts", "**/test-support.ts"],
      reporter: ["text"],
      reportsDirectory: "reports/coverage-integration",
      thresholds: { lines: 100, functions: 100 },
    },
  },
});
