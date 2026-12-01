import { lstat, readdir, stat } from "node:fs/promises";
import { extname, join } from "node:path";

export type AssetKind = "html" | "css" | "js" | "image" | "font" | "json" | "xml" | "text" | "other";

export interface Asset {
  path: string;
  kind: AssetKind;
  bytes: number;
}

export interface SkippedEntry {
  path: string;
  reason: "symlink";
}

export interface AssetInventory {
  assets: Asset[];
  skipped: SkippedEntry[];
}

const kindsByExtension: Record<string, AssetKind> = {
  ".html": "html",
  ".css": "css",
  ".js": "js",
  ".mjs": "js",
  ".png": "image",
  ".jpg": "image",
  ".jpeg": "image",
  ".gif": "image",
  ".svg": "image",
  ".webp": "image",
  ".avif": "image",
  ".ico": "image",
  ".woff": "font",
  ".woff2": "font",
  ".ttf": "font",
  ".otf": "font",
  ".json": "json",
  ".webmanifest": "json",
  ".xml": "xml",
  ".txt": "text",
};

/**
 * Lists every regular file under `root`. Symlinks are reported and never followed:
 * following one could read outside the root the server was configured with.
 */
export async function listAssets(root: string): Promise<AssetInventory> {
  const inventory: AssetInventory = { assets: [], skipped: [] };
  await walk(root, "", inventory);
  return inventory;
}

// Depth-first with each directory's names sorted, so the order never depends on the filesystem.
async function walk(root: string, relativeDir: string, inventory: AssetInventory): Promise<void> {
  for (const name of (await readdir(join(root, relativeDir))).sort()) {
    const path = relativeDir === "" ? name : `${relativeDir}/${name}`;
    const entry = await lstat(join(root, path));
    if (entry.isSymbolicLink()) {
      inventory.skipped.push({ path, reason: "symlink" });
    } else if (entry.isDirectory()) {
      await walk(root, path, inventory);
    } else {
      inventory.assets.push({ path, kind: kindOf(name), bytes: entry.size });
    }
  }
}

function kindOf(fileName: string): AssetKind {
  return kindsByExtension[extname(fileName).toLowerCase()] ?? "other";
}

/** True when `root` exists and is a directory the server can read. */
export async function isReadableDirectory(root: string): Promise<boolean> {
  try {
    return (await stat(root)).isDirectory();
  } catch {
    return false;
  }
}
