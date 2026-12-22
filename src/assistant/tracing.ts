// Each of these turns on the traces of LangChain, which carry the question as it was written (B-28).
const SWITCHES = ["LANGSMITH_TRACING_V2", "LANGCHAIN_TRACING_V2", "LANGSMITH_TRACING", "LANGCHAIN_TRACING"];

/**
 * For the whole process, which in the application only serves people. The evaluations trace made-up data: they run the
 * loop themselves, and never go through here.
 */
export function turnOffTracing(): void {
  for (const name of SWITCHES) if (process.env[name] !== undefined) process.env[name] = "false";
}
