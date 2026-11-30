import { execFile } from "node:child_process";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { useTempDirs } from "./support/fixtures.ts";

const run = promisify(execFile);
const repoRoot = resolve(import.meta.dirname, "..");
const script = join(repoRoot, "test", "support", "discover-extensions.ts");

const { makeTempDir } = useTempDirs();

interface Discovered {
  errors: unknown[];
  extensions: { path: string; events: string[] }[];
}

describe("Pi extension discovery", () => {
  it("loads exactly one extension from the extensions folder, without loading helper folders", async () => {
    const scratch = await makeTempDir();

    const { stdout } = await run(process.execPath, [script, join(repoRoot, "extensions"), scratch]);

    const result = JSON.parse(stdout) as Discovered;
    expect(result.errors).toEqual([]);
    expect(result.extensions).toEqual([
      {
        path: join(repoRoot, "extensions", "agent-sources", "index.ts"),
        events: ["resources_discover"],
      },
    ]);
  });
});
