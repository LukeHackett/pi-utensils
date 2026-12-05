import { access, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { findDocsProblems } from "./support/docs.ts";

const extensionsRoot = resolve(import.meta.dirname, "..", "extensions");

/** Every `extensions/<name>/index.ts`, which is the layout Pi treats as one extension. */
async function listExtensions(): Promise<string[]> {
  const entries = await readdir(extensionsRoot, { withFileTypes: true });
  const names: string[] = [];
  for (const entry of entries.filter((candidate) => candidate.isDirectory())) {
    const hasEntryPoint = await access(join(extensionsRoot, entry.name, "index.ts")).then(
      () => true,
      () => false,
    );
    if (hasEntryPoint) {
      names.push(entry.name);
    }
  }
  return names.sort();
}

const extensionNames = await listExtensions();

describe("extensions", () => {
  it("contains at least one extension", () => {
    expect(extensionNames.length).toBeGreaterThan(0);
  });

  describe.each(extensionNames)("%s", (extensionName) => {
    it("is documented", async () => {
      expect(await findDocsProblems("extensions", extensionName)).toEqual([]);
    });
  });
});
