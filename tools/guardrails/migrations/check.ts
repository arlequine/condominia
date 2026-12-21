// What a PR may do with the migrations (ADR-0024): add new ones, that lose no data. During a deploy the previous version
// of the app is still running, and it must keep working with the new schema.

export interface MigrationChange {
  path: string;
  /** What it does, if it is new. Null if it already existed, and the PR edits or deletes it. */
  added: string | null;
}

export interface Problem {
  path: string;
  reason: string;
}

export type MigrationCheck =
  | { kind: "safe"; count: number }
  | { kind: "exempted"; reason: string; problems: Problem[] }
  | { kind: "unsafe"; problems: Problem[] };

export function isMigration(path: string): boolean {
  return /^database\/migrations\/[^/]+\.sql$/.test(path);
}

/** Against what `executed` returns: in lower case, and with one space between words. */
const DESTRUCTIVE: [RegExp, string][] = [
  [/\bdrop (table|column|schema|type|sequence|view|materialized view|extension|database|owned)\b/, "borra"],
  // The word "column" is optional. The others lose no data.
  [/\balter table\b[^;]*\bdrop (?!column\b|constraint\b|default\b|not null\b|identity\b|expression\b)/, "borra una columna"],
  [/\btruncate\b/, "vacía una tabla"],
  [/\bdelete from\b/, "borra filas"],
  // With an alias or without it. Not `for update`, `on update` or `grant update`.
  [/\bupdate (only )?[\w".]+ (as )?(\w+ )?set\b/, "cambia filas"],
  [/\brename\b/, "cambia un nombre"],
  [/\balter (column )?[\w"]+ (set data )?type\b/, "cambia el tipo de una columna"],
  [/\bset not null\b/, "obliga a que una columna tenga valor"],
];

/** The body of a function is not run by the migration that creates it. That of a `do` block is. */
function executed(sql: string): string {
  return sql
    .replace(/--.*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/(do )?(\$\w*\$).*?\2/g, (block: string, isDo: string | undefined) => (isDo ? block : " "))
    .replace(/'[^']*'/g, " ");
}

const EXEMPTION = /^Migración no aditiva:(.*)/m;

export function checkMigrations(changes: MigrationChange[], prBody: string): MigrationCheck {
  const problems = changes.flatMap(({ path, added }) => {
    // Whoever applied it will not apply it again: their database would be different forever.
    if (added === null) return [{ path, reason: "ya existía: una migración aplicada no se edita ni se borra" }];
    const statements = executed(added);
    return DESTRUCTIVE.filter(([pattern]) => pattern.test(statements)).map(([, reason]) => ({ path, reason }));
  });
  if (problems.length === 0) return { kind: "safe", count: changes.length };
  const reason = (EXEMPTION.exec(prBody)?.[1] ?? "").trim();
  return reason === "" ? { kind: "unsafe", problems } : { kind: "exempted", reason, problems };
}
