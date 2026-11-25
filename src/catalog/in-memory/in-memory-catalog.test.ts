// Runs the repository contract against the in-memory adapter.
import { describeCatalogRepositoryContract } from "../catalog-repository.contract.ts";
import { InMemoryCatalog } from "./in-memory-catalog.ts";

describeCatalogRepositoryContract("InMemoryCatalog", async () => {
  const repo = new InMemoryCatalog();
  return {
    repo,
    addSection: async (sectionId, residentialId) => repo.addSection(sectionId, residentialId),
    auditEntries: async () => repo.auditEntries(),
  };
});
