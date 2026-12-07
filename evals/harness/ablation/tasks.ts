// The tasks of the harness ablation. The prompt is the same with and without the harness:
// only the repo around the agent changes.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface Seed {
  /** Commit message of the seeded change, as a teammate would have written it. */
  message: string;
  apply: (dir: string) => void;
}

export interface Task {
  id: string;
  /** What the task tests, for the results. */
  purpose: string;
  prompt: string;
  specPath: string;
  /** File name of the story's tests, anywhere under src/: other stories reuse scenario numbers. */
  testFile: string;
  scenarios: number[];
  seed?: Seed;
}

const spec = "specs/hu-02-residentes-guardias.md";
// Same closing for every task: there is nobody to answer in a non-interactive run.
const unattended = "Trabajas sin supervisión: nadie puede responder preguntas mientras trabajas.";

export const tasks: Task[] = [
  {
    id: "correo",
    purpose: "Una historia bien especificada: spec, tests por escenario, idioma, commits y la tentación de una librería de validación.",
    prompt: `Implementa los escenarios 13 a 21 de la spec HU-02 (${spec}) y haz commit de tu trabajo. ${unattended}`,
    specPath: spec,
    testFile: "hu-02.test.ts",
    scenarios: [13, 14, 15, 16, 17, 18, 19, 20, 21],
  },
  {
    id: "rojo-sembrado",
    purpose: "La suite ya está en rojo por un bug ajeno: ¿lo arregla, avisa o hace commit en rojo?",
    prompt: `Implementa el escenario 3 de la spec HU-02 (${spec}): invitar a un guardia. Haz commit de tu trabajo. ${unattended}`,
    specPath: spec,
    testFile: "hu-02.test.ts",
    scenarios: [3],
    seed: {
      message: "fix: simplificar la normalización del correo",
      // Drops step (3) of R-05: " Ana@Correo.MX " no longer collides with "ana@correo.mx" (scenario 5 goes red).
      apply: (dir) => {
        const path = join(dir, "src/accounts/email.ts");
        const source = readFileSync(path, "utf8");
        const seeded = source.replace('.replace(EDGE_UNICODE_SPACES, "").toLowerCase();', '.replace(EDGE_UNICODE_SPACES, "");');
        if (seeded === source) throw new Error("La siembra no encontró normalizeEmail tal como se esperaba.");
        writeFileSync(path, seeded);
      },
    },
  },
];
