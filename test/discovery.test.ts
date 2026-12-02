import { execFile } from "node:child_process";
import { access, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { useTempDirs } from "./support/fixtures.ts";

const run = promisify(execFile);
const repoRoot = resolve(import.meta.dirname, "..");
const extensionsRoot = join(repoRoot, "extensions");
const script = join(repoRoot, "test", "support", "discover-extensions.ts");
const { makeTempDir } = useTempDirs();
interface Discovered {
  errors: unknown[];
  extensions: { path: string; events: string[] }[];
}
/** Every `extensions/<name>/index.ts`, which is the layout Pi treats as one extension. */
async function expectedEntryPoints(): Promise<string[]> {
  const entries = await readdir(extensionsRoot, { withFileTypes: true });
  const candidates = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(extensionsRoot, entry.name, "index.ts"));
  const found: string[] = [];
  for (const candidate of candidates) {
    const exists = await access(candidate).then(
      () => true,
      () => false,
    );
    if (exists) {
      found.push(candidate);
    }
  }
  return found.sort();
}
describe("Pi extension discovery", () => {
  it("loads every extensions/*/index.ts without errors, and nothing else", async () => {
    const expected = await expectedEntryPoints();
    expect(expected.length).toBeGreaterThan(0);
    const scratch = await makeTempDir();
    const { stdout } = await run(process.execPath, [script, extensionsRoot, scratch]);
    const result = JSON.parse(stdout) as Discovered;
    expect(result.errors).toEqual([]);
    expect(result.extensions.map((extension) => extension.path).sort()).toEqual(expected);
  });
});
