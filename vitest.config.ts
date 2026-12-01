import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "tools/**/*.test.ts"],
    // A focused test (.only) must fail the run, not silently skip the rest of the suite.
    allowOnly: false,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts", "tools/**/*.ts"],
      exclude: ["**/*.test.ts", "tools/**/test-support.ts", "tools/**/main.ts", "src/**/*.contract.ts", "src/**/types.ts", "src/**/ports.ts"],
      reporter: ["text", "html"],
      reportsDirectory: "reports/coverage",
      // Coverage is a floor, not proof: mutation testing (npm run mutation) is what shows the tests check anything.
      thresholds: { lines: 100, functions: 100, statements: 99, branches: 97 },
    },
  },
});
