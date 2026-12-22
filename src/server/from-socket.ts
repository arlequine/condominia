import type { IncomingMessage } from "node:http";

/**
 * Attempts to log in are counted by address (acceso §6), and the address is that of the connection: anyone can write
 * whatever they want in the header.
 */
export function fromSocket(request: Request, { socket }: Pick<IncomingMessage, "socket">): Request {
  const headers = new Headers(request.headers);
  headers.set("x-forwarded-for", socket.remoteAddress ?? "");
  return new Request(request, { headers });
}
