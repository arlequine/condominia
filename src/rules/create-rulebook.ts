// Use case: create a rulebook of a subdivision (spec HU-12, R-14).
import { normalizeName, textLength } from "../catalog/normalize.ts";
import { err, ok } from "../catalog/types.ts";
import type { Actor, Result, SubdivisionId } from "../catalog/types.ts";
import { cleanTitle } from "./clean-text.ts";
import { MAX_NAME_LENGTH } from "./limits.ts";
import { manages } from "./manages.ts";
import { messages } from "./messages.ts";
import type { CreateRulebookDeps } from "./ports.ts";
import type { Rulebook } from "./types.ts";

export interface CreateRulebookCommand {
  actor: Actor;
  subdivisionId: SubdivisionId;
  name: string;
}

export type CreateRulebookError = {
  type: "FORBIDDEN" | "EMPTY_NAME" | "NAME_TOO_LONG" | "SUBDIVISION_NOT_FOUND" | "RULEBOOK_ALREADY_EXISTS";
  message: string;
};

export async function createRulebook(cmd: CreateRulebookCommand, deps: CreateRulebookDeps): Promise<Result<Rulebook, CreateRulebookError>> {
  // 1. Role (R-02), no lookups.
  if (cmd.actor.role !== "admin") return err({ type: "FORBIDDEN", message: messages.forbidden() });

  // 2. Shape (R-14), no lookups.
  const name = cleanTitle(cmd.name);
  if (name === "") return err({ type: "EMPTY_NAME", message: messages.emptyName() });
  if (textLength(name) > MAX_NAME_LENGTH) return err({ type: "NAME_TOO_LONG", message: messages.nameTooLong() });

  // 3. Existence and scope look the same from outside (R-02).
  if (!(await manages(cmd.actor, cmd.subdivisionId, deps.repo))) {
    return err({ type: "SUBDIVISION_NOT_FOUND", message: messages.subdivisionNotFound() });
  }

  // 4. Unique name (R-14) and atomic save with its audit entry (R-03). The repository is who knows for sure.
  const rulebook: Rulebook = {
    id: deps.ids.newRulebookId(),
    subdivisionId: cmd.subdivisionId,
    name,
    normalizedName: normalizeName(name),
  };
  const saved = await deps.repo.saveRulebook(rulebook, {
    id: deps.ids.newAuditEntryId(),
    actorId: cmd.actor.id,
    occurredAt: deps.clock.now(),
    action: "RULEBOOK_CREATED",
    subdivisionId: rulebook.subdivisionId,
    name,
  });
  if (saved.ok) return ok(rulebook);
  const existing = await deps.repo.findRulebookByName(rulebook.subdivisionId, rulebook.normalizedName);
  return err({ type: "RULEBOOK_ALREADY_EXISTS", message: messages.rulebookAlreadyExists(existing?.name ?? name) });
}
