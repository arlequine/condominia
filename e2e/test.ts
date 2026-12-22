import { expect, test as base } from "@playwright/test";
import type { BrowserContext, BrowserContextOptions, Page, Response } from "@playwright/test";

export { expect } from "@playwright/test";

export const PASSWORD = "condominia"; // docs/datos-de-prueba.md

export async function logIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

/**
 * Opens an address and returns all that the browser received for it: the page, and what the API answered. A leak
 * breaks nothing and may not be shown, so what is shown is not enough.
 */
export async function received(page: Page, path: string): Promise<string> {
  // What the previous screen was still asking for would be lost halfway.
  await page.waitForLoadState("networkidle");
  const bodies: Promise<string>[] = [];
  const collect = (response: Response) => {
    if (response.url().includes("/v1/")) bodies.push(response.text());
  };
  page.on("response", collect);
  const response = await page.goto(path, { waitUntil: "networkidle" });
  page.off("response", collect);
  return [await response!.text(), ...(await Promise.all(bodies))].join("\n");
}

// Each person logs in once: the app allows 30 logins every 5 minutes from one address (MAX_LOGINS).
const sessions = new Map<string, Awaited<ReturnType<BrowserContext["storageState"]>>>();

/** What the browser did not load because of public/_headers. The screen may look fine without it. */
function blockedIn(context: BrowserContext): string[] {
  const blocked: string[] = [];
  context.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) blocked.push(message.text());
  });
  return blocked;
}

interface Fixtures {
  /** A browser of their own, already at home. */
  as: (email: string, options?: BrowserContextOptions) => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  context: async ({ context }, use) => {
    const blocked = blockedIn(context);
    await use(context);
    expect(blocked).toEqual([]);
  },
  as: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    const blocked: string[][] = [];
    await use(async (email, options = {}) => {
      const session = sessions.get(email);
      const context = await browser.newContext({ ...options, ...(session && { storageState: session }) });
      contexts.push(context);
      blocked.push(blockedIn(context));
      const page = await context.newPage();
      if (session) {
        await page.goto("/");
      } else {
        await logIn(page, email);
        await page.waitForURL("/");
        sessions.set(email, await context.storageState());
      }
      return page;
    });
    for (const context of contexts) await context.close();
    expect(blocked.flat()).toEqual([]);
  },
});
