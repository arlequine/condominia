import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

// The hook runs this entry point as a process; v8 coverage does not see it (same as site-inspector/main.ts).
const main = fileURLToPath(new URL("./main.ts", import.meta.url));

test("the CLI process forwards run()'s exit code and output", () => {
  const cli = spawnSync(process.execPath, [main], { encoding: "utf8" });

  expect(cli.status).toBe(2);
  expect(cli.stdout).toBe("");
  expect(cli.stderr).toBe("Uso: validate-report <reporte.json> --rules <reglas.json> [--root <carpeta del sitio>]\n");
});
