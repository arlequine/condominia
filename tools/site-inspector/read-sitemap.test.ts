import { symlink } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { callTool, makeSite, makeTempDir, textOf } from "./test-support.ts";

const noRobots = { found: false, sitemapDirectives: [], errors: [] };
const noSitemap = { found: false, valid: false, urls: [], errors: [] };

describe("read_sitemap", () => {
  test("a site without robots.txt nor sitemap.xml is a normal result (a finding), not a tool error", async () => {
    const root = await makeSite({ "index.html": "<!doctype html>" });

    const result = await callTool(root, "read_sitemap");

    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ robots: noRobots, sitemap: noSitemap });
    expect(JSON.parse(textOf(result))).toEqual({ robots: noRobots, sitemap: noSitemap });
  });

  test("reads the Sitemap directives of robots.txt and the URLs of a urlset, in document order", async () => {
    const root = await makeSite({
      "robots.txt": [
        "# Sitemap: https://ignored.example/commented.xml",
        "User-agent: *",
        "Disallow:\r", // Windows line ending in an otherwise Unix file
        "sitemap:   https://example.com/sitemap.xml  ",
        "Not-a-sitemap: https://ignored.example/prefixed.xml",
        "Sitemaps: https://ignored.example/plural.xml",
        "Sitemap: https://example.com/blog-sitemap.xml",
      ].join("\n"),
      "sitemap.xml": `<?xml version="1.0" encoding="UTF-8"?>
        <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
          <url><loc>https://example.com/</loc><lastmod>2026-11-01</lastmod></url>
          <url><loc> https://example.com/about </loc></url>
        </urlset>`,
    });

    const result = await callTool(root, "read_sitemap");

    expect(result.structuredContent).toEqual({
      robots: {
        found: true,
        sitemapDirectives: ["https://example.com/sitemap.xml", "https://example.com/blog-sitemap.xml"],
        errors: [],
      },
      sitemap: { found: true, valid: true, urls: ["https://example.com/", "https://example.com/about"], errors: [] },
    });
  });

  test("a sitemap index lists the child sitemaps it points to", async () => {
    const root = await makeSite({
      "sitemap.xml": `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
          <sitemap><loc>https://example.com/pages.xml</loc></sitemap>
        </sitemapindex>`,
    });

    const result = await callTool(root, "read_sitemap");

    expect(result.structuredContent).toMatchObject({
      sitemap: { found: true, valid: true, urls: ["https://example.com/pages.xml"], errors: [] },
    });
  });

  test("accepts a namespace-prefixed urlset", async () => {
    const root = await makeSite({
      "sitemap.xml": `<sm:urlset xmlns:sm="http://www.sitemaps.org/schemas/sitemap/0.9">
          <sm:url><sm:loc>https://example.com/</sm:loc></sm:url>
        </sm:urlset>`,
    });

    const result = await callTool(root, "read_sitemap");

    expect(result.structuredContent).toMatchObject({
      sitemap: { found: true, valid: true, urls: ["https://example.com/"], errors: [] },
    });
  });

  test.each([
    ["malformed XML", "<urlset><url><loc>https://example.com/</loc></urlset>", /^XML mal formado \(línea \d+\): .+/],
    ["a root element that is not a sitemap", "<html><body>404</body></html>", /^El elemento raíz debe ser <urlset> o <sitemapindex>\.$/],
    ["a <url> entry without <loc>", "<urlset><url><lastmod>2026-11-01</lastmod></url></urlset>", /^Una entrada <url> no tiene <loc>\.$/],
    ["a <url> entry that is plain text", "<urlset><url>https://example.com/</url></urlset>", /^Una entrada <url> no tiene <loc>\.$/],
    ["a blank <loc>", "<urlset><url><loc>  </loc></url></urlset>", /^Una entrada <url> no tiene <loc>\.$/],
    ["an empty urlset", "<urlset></urlset>", /^El sitemap no contiene ninguna URL\.$/],
    ["a urlset with no <url> children", "<urlset><comment>todo</comment></urlset>", /^El sitemap no contiene ninguna URL\.$/],
  ])("%s is found but invalid, and says why", async (_case, xml, expectedError) => {
    const root = await makeSite({ "sitemap.xml": xml });

    const result = await callTool(root, "read_sitemap");

    expect(result.isError).toBeFalsy();
    const { sitemap } = result.structuredContent as { sitemap: typeof noSitemap & { errors: string[] } };
    expect(sitemap).toMatchObject({ found: true, valid: false, urls: [] });
    expect(sitemap.errors).toHaveLength(1);
    expect(sitemap.errors[0]).toMatch(expectedError);
  });

  test("symlinked robots.txt and sitemap.xml are reported and never followed outside the root", async () => {
    const outside = await makeSite({
      "robots.txt": "Sitemap: https://attacker.example/leak.xml",
      "sitemap.xml": "<urlset><url><loc>https://attacker.example/</loc></url></urlset>",
    });
    const root = await makeSite({ "index.html": "<!doctype html>" });
    await symlink(join(outside, "robots.txt"), join(root, "robots.txt"));
    await symlink(join(outside, "sitemap.xml"), join(root, "sitemap.xml"));

    const result = await callTool(root, "read_sitemap");

    expect(result.structuredContent).toEqual({
      robots: { ...noRobots, found: true, errors: ["robots.txt es un enlace simbólico y no se sigue."] },
      sitemap: { ...noSitemap, found: true, errors: ["sitemap.xml es un enlace simbólico y no se sigue."] },
    });
    expect(textOf(result)).not.toContain("attacker");
  });

  test("is a tool error when the configured root is not a readable directory", async () => {
    const root = join(await makeTempDir(), "missing");

    const result = await callTool(root, "read_sitemap");

    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe(`La raíz del sitio no es una carpeta legible: ${root}`);
  });
});
