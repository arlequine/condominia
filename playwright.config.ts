// The main flows, in a real browser (ADR-0016). It resets the LOCAL database before and after.
import { defineConfig, devices } from "@playwright/test";
import { PORT } from "./e2e/local.ts";

export default defineConfig({
  testDir: "e2e",
  outputDir: "reports/e2e",
  globalSetup: "./e2e/global-setup.ts",
  forbidOnly: true,
  // They share one database.
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${PORT}`,
    locale: "es-MX",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `pnpm run build && pnpm run start --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/login`,
    // The build keeps the variables of .dev.vars.e2e, whatever .dev.vars says.
    env: { CLOUDFLARE_ENV: "e2e" },
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
