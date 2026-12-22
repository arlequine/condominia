// The API with the real services, served by Next.js until the web is a Worker (ADR-0023).
import "server-only";
import { createApi } from "../api/api.ts";
import { assistantFor, conversationsFor } from "./assistant.ts";
import { sessions, transactAs } from "./database.ts";
import { env } from "./env.ts";

export const api = createApi(() => ({
  origin: new URL(env("BETTER_AUTH_URL")).origin,
  sessions: sessions(),
  transactAs,
  assistantFor,
  conversationsFor,
}));
