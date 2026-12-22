// The search of HU-12 as a tool of the model (specs/asistente-reglamento.md §5).
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import type { Result } from "../catalog/types.ts";
import { formatMatches } from "../rules/build-rules-prompt.ts";
import type { SearchRulesError } from "../rules/search-rules.ts";
import type { RuleMatch } from "../rules/types.ts";
import { SearchUnavailable, ToolRejection } from "./tool-errors.ts";

/** It already acts for whoever asks: neither the question nor the model can change who that is (B-03). */
export type SearchRules = (cmd: { question: string }) => Promise<Result<RuleMatch[], SearchRulesError>>;

/** `withIds`: for who can withdraw articles, whose tool asks for the id (B-13). */
export function searchRulesTool(search: SearchRules, options: { withIds?: boolean } = {}) {
  return tool(
    async ({ query }): Promise<[string, RuleMatch[]]> => {
      const result = await search({ question: query });
      if (result.ok) return [result.value.length === 0 ? "Ningún artículo coincide con la búsqueda." : formatMatches(result.value, options), result.value];
      if (result.error.type === "UNAVAILABLE") throw new SearchUnavailable(result.error.message);
      throw new ToolRejection(result.error.message);
    },
    {
      name: "search_rules",
      description:
        "Busca en los reglamentos de la privada por significado, no por palabras exactas. Devuelve hasta 5 fragmentos, del más parecido al menos. Que se parezcan no significa que respondan.",
      // Any other argument is dropped. The length is up to the search (HU-12 R-09).
      schema: z.object({ query: z.string().describe("Lo que se busca, de 1 a 500 caracteres. Un solo tema por búsqueda.") }),
      // The text is for the model; the matches, for the application (B-10).
      responseFormat: "content_and_artifact",
    },
  );
}
