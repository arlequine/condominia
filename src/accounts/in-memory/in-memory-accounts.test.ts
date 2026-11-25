// Runs the account repository contract against the in-memory adapter.
import { describeAccountRepositoryContract } from "../accounts-repository.contract.ts";
import { InMemoryAccounts } from "./in-memory-accounts.ts";

describeAccountRepositoryContract("InMemoryAccounts", async () => {
  const repo = new InMemoryAccounts();
  return {
    repo,
    addUnit: async (location) => repo.addUnit(location),
    auditEntries: async () => repo.auditEntries(),
  };
});
