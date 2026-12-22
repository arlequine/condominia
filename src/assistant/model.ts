// The model of the assistant, chosen by configuration and not in code (specs/asistente-reglamento.md, B-11).
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";

// By name: initChatModel looks for the package while it runs, and in a Worker there are no packages (ADR-0027). Each one
// is only loaded if it is the one chosen.
const PROVIDERS = new Map<string, (model: string) => Promise<BaseChatModel>>(
  Object.entries({
    anthropic: async (model: string) => new (await import("@langchain/anthropic")).ChatAnthropic({ model }),
    "google-genai": async (model: string) => new (await import("@langchain/google-genai")).ChatGoogleGenerativeAI({ model }),
    // Only locally: a deployed Worker does not reach this machine.
    ollama: async (model: string) => new (await import("@langchain/ollama")).ChatOllama({ model }),
    xai: async (model: string) => new (await import("@langchain/xai")).ChatXAI({ model }),
  }),
);

/** `provider:model`, as in ASSISTANT_MODEL. The key of the provider must be configured: without it, this already fails. */
export async function modelFromConfig(spec: string | undefined): Promise<BaseChatModel> {
  const parts = /^([a-z-]+):(.+)$/.exec(spec ?? "");
  if (parts === null) throw new Error("ASSISTANT_MODEL debe tener la forma proveedor:modelo");
  const provider = PROVIDERS.get(parts[1]!);
  if (provider === undefined) throw new Error(`ASSISTANT_MODEL nombra un proveedor desconocido: ${parts[1]}`);
  return provider(parts[2]!);
}
