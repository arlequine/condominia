// The model of the assistant, chosen by configuration and not in code (specs/asistente-reglamento.md, B-11).
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { initChatModel } from "langchain";

/** `provider:model`, as in ASSISTANT_MODEL. The provider's package must be installed, and its key configured. */
export async function modelFromConfig(spec: string | undefined): Promise<BaseChatModel> {
  const parts = /^([a-z-]+):(.+)$/.exec(spec ?? "");
  if (parts === null) throw new Error("ASSISTANT_MODEL debe tener la forma proveedor:modelo");
  // The instance of the provider, not a wrapper: errors show up now, not on the first question.
  const configurable = await initChatModel(parts[2]!, { modelProvider: parts[1]! });
  return configurable._getModelInstance() as Promise<BaseChatModel>;
}
