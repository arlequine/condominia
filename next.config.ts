import type { NextConfig } from "next";

const config: NextConfig = {
  // Next.js would write its own instructions for agents in AGENTS.md. Ours are in CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
