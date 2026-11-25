import { symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { callTool, makeSite, makeTempDir, textOf } from "./test-support.ts";

describe("list_public_assets", () => {
  test("inventories every published file, recursively and sorted, with kind and size", async () => {
    const root = await makeSite({
      "index.html": "<!doctype html>",
      "assets/app.js": "console.log(1)",
      "assets/app.css": "body{}",
      "img/logo.svg": "<svg/>",
      "fonts/inter.woff2": "font",
      "robots.txt": "User-agent: *",
      "sitemap.xml": "<urlset/>",
      "manifest.json": "{}",
      "favicon.ico": "ico",
      "CNAME": "example.com",
    });

    const result = await callTool(root, "list_public_assets");

    const expected = {
      assets: [
        { path: "CNAME", kind: "other", bytes: 11 },
        { path: "assets/app.css", kind: "css", bytes: 6 },
        { path: "assets/app.js", kind: "js", bytes: 14 },
        { path: "favicon.ico", kind: "image", bytes: 3 },
        { path: "fonts/inter.woff2", kind: "font", bytes: 4 },
        { path: "img/logo.svg", kind: "image", bytes: 6 },
        { path: "index.html", kind: "html", bytes: 15 },
        { path: "manifest.json", kind: "json", bytes: 2 },
        { path: "robots.txt", kind: "text", bytes: 13 },
        { path: "sitemap.xml", kind: "xml", bytes: 9 },
      ],
      skipped: [],
    };
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual(expected);
    // The model reads the same data as text: structured data, never raw file contents.
    expect(JSON.parse(textOf(result))).toEqual(expected);
  });

  test.each([
    [".mjs", "js"],
    [".png", "image"],
    [".jpg", "image"],
    [".JPEG", "image"],
    [".gif", "image"],
    [".webp", "image"],
    [".avif", "image"],
    [".woff", "font"],
    [".ttf", "font"],
    [".otf", "font"],
    [".webmanifest", "json"],
  ])("classifies %s files as %s", async (extension, kind) => {
    const root = await makeSite({ [`file${extension}`]: "x" });

    const result = await callTool(root, "list_public_assets");

    expect(result.structuredContent).toEqual({ assets: [{ path: `file${extension}`, kind, bytes: 1 }], skipped: [] });
  });

  test("does not follow symlinks, so it never reads outside the root", async () => {
    const outside = await makeSite({ "secret.txt": "do not list me", "nested/key.pem": "key" });
    const root = await makeSite({ "index.html": "<!doctype html>" });
    await symlink(join(outside, "secret.txt"), join(root, "leak.txt"));
    await symlink(outside, join(root, "leak-dir"));

    const result = await callTool(root, "list_public_assets");

    expect(result.structuredContent).toEqual({
      assets: [{ path: "index.html", kind: "html", bytes: 15 }],
      skipped: [
        { path: "leak-dir", reason: "symlink" },
        { path: "leak.txt", reason: "symlink" },
      ],
    });
    expect(textOf(result)).not.toContain("secret");
  });

  test.each([
    ["does not exist", async () => join(await makeTempDir(), "missing")],
    [
      "is a file",
      async () => {
        const file = join(await makeTempDir(), "dist");
        await writeFile(file, "not a directory");
        return file;
      },
    ],
  ])("is a tool error when the configured root %s", async (_case, makeRoot) => {
    const root = await makeRoot();

    const result = await callTool(root, "list_public_assets");

    expect(result.isError).toBe(true);
    expect(result.structuredContent).toBeUndefined();
    expect(textOf(result)).toBe(`La raíz del sitio no es una carpeta legible: ${root}`);
  });
});
