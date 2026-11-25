import { describe, expect, test } from "vitest";
import { connect } from "./test-support.ts";

describe("site-inspector: discovery", () => {
  test("identifies itself and offers tools during initialize", async () => {
    const client = await connect("/unused");

    expect(client.getServerVersion()?.name).toBe("site-inspector");
    expect(client.getServerCapabilities()?.tools).toBeDefined();
  });

  test("tools/list exposes exactly the three read-only tools", async () => {
    const client = await connect("/unused");

    const { tools } = await client.listTools();

    expect(tools.map((tool) => tool.name).sort()).toEqual(["inspect_html_pages", "list_public_assets", "read_sitemap"]);
    for (const tool of tools) {
      expect(tool.description, tool.name).toMatch(/\S{10,}/);
      expect(tool.inputSchema.type, tool.name).toBe("object");
      expect(tool.outputSchema?.type, tool.name).toBe("object");
      expect(tool.annotations?.readOnlyHint, tool.name).toBe(true);
      expect(tool.annotations?.openWorldHint, tool.name).toBe(false);
    }
  });

  test("each tool has a title and declares the shape of its structured output", async () => {
    const client = await connect("/unused");

    const { tools } = await client.listTools();
    const byName = new Map(tools.map((tool) => [tool.name, tool]));

    expect(byName.get("list_public_assets")?.title).toBe("List public assets");
    const assetsOutput = byName.get("list_public_assets")?.outputSchema;
    expect(assetsOutput?.required).toEqual(["assets", "skipped"]);
    expect(assetsOutput?.properties).toMatchObject({
      assets: { items: { required: ["path", "kind", "bytes"] } },
      skipped: { items: { required: ["path", "reason"] } },
    });
    expect(byName.get("read_sitemap")?.title).toBe("Read sitemap");
    const sitemapOutput = byName.get("read_sitemap")?.outputSchema;
    expect(sitemapOutput?.required).toEqual(["robots", "sitemap"]);
    expect(sitemapOutput?.properties).toMatchObject({
      robots: { required: ["found", "sitemapDirectives", "errors"] },
      sitemap: { required: ["found", "valid", "urls", "errors"] },
    });
    const pagesOutput = byName.get("inspect_html_pages")?.outputSchema;
    expect(byName.get("inspect_html_pages")?.title).toBe("Inspect HTML pages");
    expect(pagesOutput?.required).toEqual(["pages"]);
    expect(pagesOutput?.properties).toMatchObject({
      pages: {
        items: {
          required: expect.arrayContaining(["path", "untrusted"]),
          properties: { untrusted: { required: ["title"] } },
        },
      },
    });
  });
});
