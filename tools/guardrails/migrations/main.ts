// CLI entry point: BASE_SHA=… HEAD_SHA=… PR_BODY=… node tools/guardrails/migrations/main.ts
// All the logic lives in run.ts and check.ts, which are unit-tested; this file only wires them to the process.
import { run } from "./run.ts";

const result = run(process.env);
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.code;
