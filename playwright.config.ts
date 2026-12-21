// The main flows, in a real browser (ADR-0016). It resets the LOCAL database before and after.
import { defineConfig, devices } from "@playwright/test";
import { LOCAL_ENV } from "./e2e/local.ts";

const PORT = 3100; // 3000 is for whoever is developing.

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
    command: `pnpm run build && pnpm run start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    env: LOCAL_ENV,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
