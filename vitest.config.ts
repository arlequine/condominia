import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "tools/**/*.test.ts", "evals/**/*.test.ts"],
    // These need a database: vitest.integration.config.ts.
    exclude: [...configDefaults.exclude, "**/*.integration.test.ts"],
    // A focused test (.only) must fail the run, not silently skip the rest of the suite.
    allowOnly: false,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts", "tools/**/*.ts", "evals/**/*.ts"],
      // Entry points that spend money or start Claude Code: run by a person, verified by their dry run.
      exclude: [
        "**/*.test.ts",
        "tools/**/test-support.ts",
        "tools/**/main.ts",
        "evals/harness/reviewer-cost.ts",
        "evals/**/run.ts",
        "src/**/*.contract.ts",
        "src/**/types.ts",
        "src/**/ports.ts",
        "src/**/postgres/*.ts",
        // Its tests need a database: vitest.integration.config.ts.
        "src/api/api.ts",
        "src/api/services.ts",
        // Where everything is connected: the E2E go through them.
        "src/client/{main,router,theme}.ts",
        "src/server/{main,api,assistant,database,env}.ts",
        "**/*.stories.ts",
        "**/*.d.ts",
      ],
      reporter: ["text", "html"],
      reportsDirectory: "reports/coverage",
      // Coverage is a floor, not proof: mutation testing (pnpm run mutation) is what shows the tests check anything.
      thresholds: { lines: 100, functions: 100, statements: 99, branches: 97 },
    },
  },
});
