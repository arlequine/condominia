import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

// The workflow runs this entry point as a process; v8 coverage does not see it (same as the other main.ts).
const main = fileURLToPath(new URL("./main.ts", import.meta.url));

test("the CLI process forwards runReview()'s exit code and output", () => {
  const cli = spawnSync(process.execPath, [main], { encoding: "utf8", env: { PATH: process.env["PATH"], NODE_ENV: "test" } });

  expect(cli.status).toBe(2);
  expect(cli.stdout).toBe("");
  expect(cli.stderr).toBe("G3 mal configurado: faltan BASE_SHA y HEAD_SHA en el entorno.\n");
});
