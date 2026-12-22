// A model for tests that streams its replies in parts, as a real one does. fakeModel() gives each reply in one piece.
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { CallbackManagerForLLMRun } from "@langchain/core/callbacks/manager";
import type { BaseMessage } from "@langchain/core/messages";
import { AIMessageChunk } from "@langchain/core/messages";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { ChatGenerationChunk } from "@langchain/core/outputs";
import type { ChatResult } from "@langchain/core/outputs";

/** Each reply is its parts, in order, and fails where an Error is and waits where a number of milliseconds is; "hang" waits until the call is cancelled. */
export type Reply = (AIMessageChunk | Error | number)[] | Error | "hang";

export class ScriptedModel extends BaseChatModel {
  readonly calls: BaseMessage[][] = [];
  /** The names of the tools each call received. */
  readonly toolsReceived: string[][] = [];
  private readonly replies: Reply[];

  constructor(replies: Reply[]) {
    super({});
    this.replies = replies;
  }

  _llmType(): string {
    return "scripted";
  }

  // As real models do: the tools and the options (a signal, who listens) go with each call.
  override bindTools(tools: StructuredToolInterface[], options: Partial<this["ParsedCallOptions"]> = {}) {
    return this.withConfig({ ...options, tools } as Partial<this["ParsedCallOptions"]>);
  }

  async _generate(messages: BaseMessage[], options: this["ParsedCallOptions"]): Promise<ChatResult> {
    let whole = new AIMessageChunk("");
    for await (const part of this._streamResponseChunks(messages, options)) whole = whole.concat(part.message as AIMessageChunk);
    return { generations: [{ text: whole.text, message: whole }] };
  }

  override async *_streamResponseChunks(
    messages: BaseMessage[],
    options: this["ParsedCallOptions"],
    runManager?: CallbackManagerForLLMRun,
  ): AsyncGenerator<ChatGenerationChunk> {
    const reply = this.replies[this.calls.length];
    this.calls.push(messages);
    this.toolsReceived.push(((options as { tools?: StructuredToolInterface[] }).tools ?? []).map(({ name }) => name));
    if (reply === undefined) throw new Error(`ScriptedModel: no reply for call ${this.calls.length}`);
    if (reply instanceof Error) throw reply;
    // Until it is cancelled, and then it fails with the reason.
    if (reply === "hang") throw await new Promise((resolve) => options.signal?.addEventListener("abort", () => resolve(options.signal?.reason)));
    for (const part of reply) {
      if (part instanceof Error) throw part;
      if (typeof part === "number") {
        await new Promise((resolve) => setTimeout(resolve, part));
        continue;
      }
      const chunk = new ChatGenerationChunk({ message: part, text: part.text });
      yield chunk;
      // Real models tell each part to whoever listens: that is how LangGraph streams them.
      await runManager?.handleLLMNewToken(part.text, undefined, undefined, undefined, undefined, { chunk });
      await new Promise(setImmediate);
    }
  }
}

export const says = (...parts: string[]): AIMessageChunk[] => parts.map((part) => new AIMessageChunk(part));

export const looksFor = (query: string, before = ""): AIMessageChunk[] => [
  ...(before ? says(before) : []),
  new AIMessageChunk({
    content: "",
    tool_call_chunks: [{ name: "search_rules", args: JSON.stringify({ query }), id: `call-${query}`, index: 0, type: "tool_call_chunk" }],
  }),
];
