// Tests against the local Supabase (pnpm exec supabase start). Apart from the default suite, which must run
// anywhere, without Docker: it is the one every commit goes through.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.integration.test.ts"],
    allowOnly: false,
    // One database for all the files.
    fileParallelism: false,
    coverage: {
      enabled: true,
      provider: "v8",
      include: ["src/**/postgres/*.ts"],
      exclude: ["**/*.test.ts", "**/test-support.ts"],
      reporter: ["text"],
      reportsDirectory: "reports/coverage-integration",
      thresholds: { lines: 100, functions: 100 },
    },
  },
});
