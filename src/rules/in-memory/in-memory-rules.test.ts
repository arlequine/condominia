// Runs the repository contract against the in-memory adapter.
import { describeRulesRepositoryContract } from "../rules-repository.contract.ts";
import { InMemoryRules } from "./in-memory-rules.ts";

describeRulesRepositoryContract("InMemoryRules", async () => {
  const repo = new InMemoryRules();
  return {
    repo,
    addSubdivision: async (location, name) => repo.addSubdivision(location, name),
    auditEntries: async () => repo.auditEntries(),
    chunksOf: async (id) => repo.chunksOf(id).map((chunk) => chunk.content),
  };
});
