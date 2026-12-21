import { test as base } from "@playwright/test";
import type { BrowserContext, BrowserContextOptions, Page } from "@playwright/test";

export { expect } from "@playwright/test";

export const PASSWORD = "condominia"; // docs/datos-de-prueba.md

export async function logIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

// Each person logs in once: the app allows 30 logins every 5 minutes from one address (MAX_LOGINS).
const sessions = new Map<string, Awaited<ReturnType<BrowserContext["storageState"]>>>();

interface Fixtures {
  /** A browser of their own, already at home. */
  as: (email: string, options?: BrowserContextOptions) => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  as: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (email, options = {}) => {
      const session = sessions.get(email);
      const context = await browser.newContext({ ...options, ...(session && { storageState: session }) });
      contexts.push(context);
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
  },
});
