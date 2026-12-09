import type { NextConfig } from "next";

const config: NextConfig = {
  // Next.js would write its own instructions for agents in AGENTS.md. Ours are in CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // initChatModel loads the package of the provider with a dynamic import(), which the bundler cannot follow
  // (ASSISTANT_MODEL, B-11). Left out of the bundle, they load from node_modules as Node does.
  serverExternalPackages: ["langchain", "@langchain/core", "@langchain/anthropic", "@langchain/xai", "@langchain/google-genai", "@langchain/ollama"],
};

export default config;
