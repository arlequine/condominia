// A model for tests that streams its replies in parts, as a real one does. fakeModel() gives each reply in one piece.
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { CallbackManagerForLLMRun } from "@langchain/core/callbacks/manager";
import type { BaseMessage } from "@langchain/core/messages";
import { AIMessageChunk } from "@langchain/core/messages";
import { ChatGenerationChunk } from "@langchain/core/outputs";
import type { ChatResult } from "@langchain/core/outputs";

/** Each reply is its parts, in order, and fails where an Error is; "hang" waits until the call is cancelled. */
export type Reply = (AIMessageChunk | Error)[] | Error | "hang";

export class ScriptedModel extends BaseChatModel {
  readonly calls: BaseMessage[][] = [];
  private readonly replies: Reply[];

  constructor(replies: Reply[]) {
    super({});
    this.replies = replies;
  }

  _llmType(): string {
    return "scripted";
  }

  override bindTools(): this {
    return this;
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
    if (reply === undefined) throw new Error(`ScriptedModel: no reply for call ${this.calls.length}`);
    if (reply instanceof Error) throw reply;
    // Until it is cancelled, and then it fails with the reason.
    if (reply === "hang") throw await new Promise((resolve) => options.signal?.addEventListener("abort", () => resolve(options.signal?.reason)));
    for (const part of reply) {
      if (part instanceof Error) throw part;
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
