// Guardrail G3: every dependency a PR adds or removes is named in an ADR that the
// PR adds or modifies, or the PR declares in its description why it needs none
// ("Sin ADR: <motivo>"). Per package, not per PR: in PR #4, parse5 slipped in
// under the ADRs written for the other dependencies.
// Pure logic: run.ts reads git and the PR description and calls checkAdr.

export const sections = ["dependencies", "devDependencies"] as const;
export type Section = (typeof sections)[number];

export interface DependencyChange {
  name: string;
  kind: "added" | "removed";
  section: Section;
}

export type AdrCheck =
  | { kind: "not-required" }
  | { kind: "adr"; changes: DependencyChange[]; adrFiles: string[] }
  /** changes: the ones no ADR names, which the exemption covers. */
  | { kind: "exempted"; changes: DependencyChange[]; reason: string }
  /** changes: the ones no ADR names. */
  | { kind: "missing"; changes: DependencyChange[] };

export interface Adr {
  path: string;
  text: string;
}

export interface AdrCheckInput {
  /** package.json at the PR base, parsed; undefined if it did not exist. */
  base: unknown;
  /** package.json at the PR head, parsed. */
  head: unknown;
  /** ADRs added, modified or renamed by the PR (see isAdrFile), with their text at the head. */
  adrs: Adr[];
  prBody: string;
}

/** Packages added or removed per section. A version bump is not a change: updating is not a decision. */
export function dependencyChanges(base: unknown, head: unknown): DependencyChange[] {
  const changes: DependencyChange[] = [];
  for (const section of sections) {
    const before = packageNames(base, section);
    const after = packageNames(head, section);
    const added = [...after].filter((name) => !before.has(name)).map((name) => ({ name, kind: "added" as const, section }));
    const removed = [...before].filter((name) => !after.has(name)).map((name) => ({ name, kind: "removed" as const, section }));
    changes.push(...[...added, ...removed].sort((a, b) => a.name.localeCompare(b.name)));
  }
  return changes;
}

/** The reason after "Sin ADR:" at the start of a line, or undefined if there is no usable one. */
export function exemptionReason(prBody: string): string | undefined {
  // "." stops at the end of the line; a trailing \r (Windows) goes away with trim().
  const reason = /^sin adr:(.*)/im.exec(prBody)?.[1]?.trim();
  if (!reason || /^<.*>$/.test(reason)) return undefined;
  return reason;
}

const adrFile = /^docs\/adr\/\d{4}-[^/]+\.md$/;

/** A numbered Markdown file directly under docs/adr/; the index and the template are not ADRs. */
export function isAdrFile(path: string): boolean {
  return adrFile.test(path);
}

/** The package name appears as a whole word: "zod" is not in "zodiac", "@types/zod" or "zod.config". */
export function mentionsPackage(text: string, name: string): boolean {
  const literal = name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  return new RegExp(`(?<![\\w@./-])${literal}(?![\\w/-]|\\.\\w)`).test(text);
}

export function checkAdr({ base, head, adrs, prBody }: AdrCheckInput): AdrCheck {
  const changes = dependencyChanges(base, head);
  if (changes.length === 0) return { kind: "not-required" };

  const uncovered = changes.filter((change) => !adrs.some((adr) => mentionsPackage(adr.text, change.name)));
  if (uncovered.length === 0) {
    const adrFiles = adrs.filter((adr) => changes.some((change) => mentionsPackage(adr.text, change.name))).map((adr) => adr.path);
    return { kind: "adr", changes, adrFiles };
  }

  const reason = exemptionReason(prBody);
  if (reason !== undefined) return { kind: "exempted", changes: uncovered, reason };

  return { kind: "missing", changes: uncovered };
}

function packageNames(pkg: unknown, section: Section): Set<string> {
  if (typeof pkg !== "object" || pkg === null) return new Set();
  const deps: unknown = (pkg as Record<string, unknown>)[section];
  if (typeof deps !== "object" || deps === null) return new Set();
  return new Set(Object.keys(deps));
}
