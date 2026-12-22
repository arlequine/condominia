import { describeThreadsContract } from "../threads.contract.ts";
import { InMemoryThreads } from "./in-memory-threads.ts";

describeThreadsContract("Conversaciones · en memoria", async () => {
  const ana = new InMemoryThreads({}, "ana");
  return { ana, cira: ana.as("cira"), minutesPass: async (minutes) => ana.minutesPass(minutes) };
});
