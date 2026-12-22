// What each role can use, and what happens when the site tools fail (specs/asistente-reglamento.md, B-02 and B-07).
import assert from "node:assert/strict";
import { AIMessage } from "@langchain/core/messages";
import { fakeModel } from "@langchain/core/testing";
import { MemorySaver } from "@langchain/langgraph";
import { tool } from "@langchain/core/tools";
import { beforeEach, describe, onTestFinished, test, vi } from "vitest";
import { z } from "zod";
import { serveSiteInspector } from "../../tools/site-inspector/http.ts";
import { makeSite } from "../../tools/site-inspector/test-support.ts";
import { ok } from "../catalog/types.ts";
import type { Role } from "../catalog/types.ts";
import type { RuleArticleId, RuleMatch } from "../rules/types.ts";
import { createAgentLoop } from "./create-agent-loop.ts";
import type { SearchRules } from "./search-rules-tool.ts";
import { connectSiteInspector } from "./site-inspector.ts";
import type { ConnectSite, SiteConnection } from "./site-inspector.ts";
import { openToolbox } from "./toolbox.ts";

const found: RuleMatch = {
  articleId: "article-7" as RuleArticleId,
  title: "Mudanzas",
  rulebook: "Interno",
  subdivision: "Los Robles",
  text: "De lunes a sábado",
  similarity: 0.9,
};
const search: SearchRules = async () => ok([]);
const SITE_TOOLS = ["inspect_html_pages", "list_public_assets", "read_sitemap"];
// Never reached here: approvals.test.ts.
const withdraw = { describe: async () => null, withdraw: async () => ok(undefined) };
const CANNOT = /No puedo consultar el sitio en este momento/;

/** Asks with the tools of the role; the model calls the tool given and then answers. */
async function ask(role: Role, connectSite: ConnectSite, toolName = "search_rules", timeoutMs?: number, searching = search) {
  const model = fakeModel()
    .respond(new AIMessage({ content: "", tool_calls: [{ name: toolName, args: { query: "perros" }, id: "1", type: "tool_call" }] }))
    .respond(new AIMessage("Listo"));
  const toolbox = await openToolbox(role, { search: searching, connectSite, withdraw }, timeoutMs);
  try {
    const result = await createAgentLoop(
      { question: "¿?", threadId: "t" },
      { model, tools: toolbox.tools, site: toolbox.site, checkpointer: new MemorySaver() },
    );
    const [first, second] = model.calls.map((call) => call.messages);
    return { result, names: toolbox.tools.map(({ name }) => name), instructions: first![0]!.text, received: second!.at(-1)!.text };
  } finally {
    await toolbox.close();
  }
}

/** The real server, over HTTP. */
const served = async (root: string) => {
  const server = await serveSiteInspector({ root, port: 0 });
  onTestFinished(() => server.close());
  return server;
};
const siteWith =
  (files: Record<string, string>): ConnectSite =>
  async () =>
    connectSiteInspector((await served(await makeSite(files))).url);
const brokenSite: ConnectSite = async () => {
  throw new Error("cannot start");
};
const answered = ok({ text: "Listo", sources: [] });

describe("Asistente · herramientas de cada rol", () => {
  beforeEach(() => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    return () => logged.mockRestore();
  });

  test("Escenario 6: herramientas de cada rol", async () => {
    for (const role of ["resident", "guard"] as const) {
      const { names, instructions } = await ask(role, siteWith({}));
      assert.deepEqual(names, ["search_rules"]);
      assert.doesNotMatch(instructions, /sitio/);
    }
    const { names, instructions } = await ask("admin", siteWith({}));
    assert.deepEqual(names.sort(), [...SITE_TOOLS, "search_rules", "withdraw_article"].sort());
    assert.match(instructions, /También puedes consultar el sitio/);
  });

  test("Escenario 43: qué necesita el modelo para retirar", async () => {
    const { instructions, received } = await ask("admin", siteWith({}), "search_rules", undefined, async () => ok([found]));
    assert.match(received, /<fragmento id="article-7" titulo="Mudanzas"/);
    assert.match(instructions, /withdraw_article/);
    for (const role of ["resident", "guard"] as const) {
      const other = await ask(role, siteWith({}), "search_rules", undefined, async () => ok([found]));
      assert.match(other.received, /<fragmento titulo="Mudanzas"/);
      assert.doesNotMatch(other.received, /article-7/);
      assert.doesNotMatch(other.instructions, /withdraw_article|[Rr]etirar/);
    }
  });

  test("Escenario 10: las herramientas del sitio fallan", async () => {
    const down = await ask("admin", brokenSite);
    assert.equal(vi.mocked(console.error).mock.calls.length, 1); // whoever runs the application finds out
    assert.deepEqual(down.result, answered);
    assert.deepEqual(down.names, ["search_rules", "withdraw_article"]);
    assert.match(down.instructions, CANNOT);
    assert.doesNotMatch(down.instructions, /También puedes/);

    // The server starts, but has nothing to read. Its own error tells the path of the folder.
    const failing = await ask("admin", async () => connectSiteInspector((await served("/missing/folder")).url), "read_sitemap");
    assert.deepEqual(failing.result, answered);
    assert.equal(failing.received, "La herramienta read_sitemap falló");
    assert.match(failing.instructions, CANNOT);

    for (const role of ["resident", "guard"] as const) {
      let started = false;
      const { result, instructions } = await ask(role, async () => {
        started = true;
        return brokenSite();
      });
      assert.deepEqual(result, answered);
      assert.equal(started, false);
      assert.doesNotMatch(instructions, CANNOT);
    }
  });

  test("the model receives what the site tools find, which are not articles (B-10)", async () => {
    const { result, received } = await ask("admin", siteWith({ "index.html": "<!doctype html>" }), "list_public_assets");
    assert.deepEqual(result, answered);
    const site = /^<sitio>\n(.*)\n<\/sitio>$/.exec(received);
    assert.deepEqual(JSON.parse(site![1]!), { assets: [{ path: "index.html", kind: "html", bytes: 15 }], skipped: [] });
  });

  const connection = (...tools: SiteConnection["tools"]) => {
    const state = { closed: 0 };
    return { state, site: { tools, close: async () => void state.closed++ } };
  };
  const named = (name: string, run: () => unknown = () => "x") => tool(run, { name, description: "x", schema: z.object({}) });

  test("a tool the server adds later is not given to the model (B-02)", async () => {
    const { site } = connection(named("read_sitemap"), named("delete_site"));
    assert.deepEqual((await ask("admin", async () => site)).names, ["search_rules", "withdraw_article", "read_sitemap"]);
  });

  test("a server with none of the tools expected is as if it were down (B-07)", async () => {
    const { site } = connection(named("site_read_sitemap"));
    const { names, instructions } = await ask("admin", async () => site);
    assert.deepEqual(names, ["search_rules", "withdraw_article"]);
    assert.match(instructions, CANNOT);
    assert.doesNotMatch(instructions, /También puedes/);
  });

  test("a server that stops halfway does not end the question (B-07)", async () => {
    const server = await served(await makeSite({}));
    const stopping: ConnectSite = async () => {
      const site = await connectSiteInspector(server.url);
      await server.close();
      return site;
    };
    const { result, received } = await ask("admin", stopping, "read_sitemap");
    assert.deepEqual(result, answered);
    assert.equal(received, "La herramienta read_sitemap falló");
  });

  test("a site tool that breaks does not end the question (B-07)", async () => {
    const { site } = connection(
      named("read_sitemap", () => {
        throw new Error("secret detail");
      }),
    );
    const { result, received } = await ask("admin", async () => site, "read_sitemap");
    assert.deepEqual(result, answered);
    assert.equal(received, "La herramienta read_sitemap falló");
  });

  test("the server is closed with the toolbox", async () => {
    const { site, state } = connection(named("read_sitemap"));
    const toolbox = await openToolbox("admin", { search, connectSite: async () => site, withdraw });
    assert.equal(state.closed, 0);
    await toolbox.close();
    assert.equal(state.closed, 1);
  });

  test("a server that takes too long is not waited for, and is closed if it ever starts (B-07)", async () => {
    const { site, state } = connection(named("read_sitemap"));
    const starting = Promise.withResolvers<SiteConnection>();
    const { result, names, instructions } = await ask("admin", () => starting.promise, "search_rules", 10);
    assert.deepEqual(result, answered);
    assert.deepEqual(names, ["search_rules", "withdraw_article"]);
    assert.match(instructions, CANNOT);
    starting.resolve(site);
    await new Promise(setImmediate);
    assert.equal(state.closed, 1);
  });

  test("a server that takes too long and then fails bothers no one", async () => {
    const starting = Promise.withResolvers<SiteConnection>();
    const { result } = await ask("admin", () => starting.promise, "search_rules", 10);
    starting.reject(new Error("late"));
    await new Promise(setImmediate); // an unhandled rejection would fail the run
    assert.deepEqual(result, answered);
  });
});
