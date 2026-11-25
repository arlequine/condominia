// CLI entry point: node tools/tech-lead-report/main.ts <reporte.json> --rules <reglas.json> [--root <carpeta>]
// All the logic lives in run.ts, which is unit-tested; this file only wires it to the process.
import { run } from "./run.ts";

const result = await run(process.argv.slice(2), process.env);
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.code;
