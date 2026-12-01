import { lstat, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadSkillsFromDir } from "@earendil-works/pi-coding-agent";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";

/** What the mocked `symlink` should do: succeed never, and fail with this error code. */
const failure = vi.hoisted(() => ({ code: "EPERM" }));

// Simulates a file system that refuses symbolic links, such as Windows without developer mode.
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    symlink: vi.fn(async () => {
      throw Object.assign(new Error(`symlink failed: ${failure.code}`), { code: failure.code });
    }),
  };
});

const { linkOrCopy } = await import("./files.ts");
const { stageSources, stagingRoot } = await import("./stage.ts");

const { makeTempDir, copyFixture } = useTempDirs();

beforeEach(() => {
  failure.code = "EPERM";
});

describe("linkOrCopy when symbolic links are not allowed", () => {
  it("copies a folder instead", async () => {
    const dir = await makeTempDir();
    await mkdir(join(dir, "source", "deep"), { recursive: true });
    await writeFile(join(dir, "source", "deep", "file.txt"), "content");

    await linkOrCopy(join(dir, "source"), join(dir, "copy"));

    expect((await lstat(join(dir, "copy"))).isSymbolicLink()).toBe(false);
    expect(await readFile(join(dir, "copy", "deep", "file.txt"), "utf8")).toBe("content");
  });

  it("copies a file instead", async () => {
    const dir = await makeTempDir();
    await writeFile(join(dir, "source.txt"), "content");

    await linkOrCopy(join(dir, "source.txt"), join(dir, "copy.txt"));

    expect(await readFile(join(dir, "copy.txt"), "utf8")).toBe("content");
  });

  it("refreshes the copy each time, dropping files that were removed", async () => {
    const dir = await makeTempDir();
    await mkdir(join(dir, "source"));
    await writeFile(join(dir, "source", "old.txt"), "old");
    await linkOrCopy(join(dir, "source"), join(dir, "copy"));
    await writeFile(join(dir, "source", "new.txt"), "new");
    await rm(join(dir, "source", "old.txt"));

    await linkOrCopy(join(dir, "source"), join(dir, "copy"));

    expect(await readdir(join(dir, "copy"))).toEqual(["new.txt"]);
  });

  it.each(["EACCES", "ENOTSUP", "EOPNOTSUPP", "UNKNOWN"])("also copies on %s", async (code) => {
    failure.code = code;
    const dir = await makeTempDir();
    await writeFile(join(dir, "source.txt"), "content");

    await linkOrCopy(join(dir, "source.txt"), join(dir, "copy.txt"));

    expect(await readFile(join(dir, "copy.txt"), "utf8")).toBe("content");
  });

  it("still reports an error that is not about symbolic links", async () => {
    failure.code = "ENOSPC";
    const dir = await makeTempDir();
    await writeFile(join(dir, "source.txt"), "content");

    await expect(linkOrCopy(join(dir, "source.txt"), join(dir, "copy.txt"))).rejects.toThrow(
      "ENOSPC",
    );
  });
});

describe("stageSources when symbolic links are not allowed", () => {
  it("stages a skill with real copies of its supporting files, and Pi still loads it", async () => {
    const cwd = await copyFixture("agent-sources", "sample-repo");

    const result = await stageSources({ cwd, providers: ["github"] });

    const staged = join(stagingRoot(cwd), "github", "skills", "code-review");
    expect((await lstat(join(staged, "references"))).isSymbolicLink()).toBe(false);
    expect(await readFile(join(staged, "references", "checklist.md"), "utf8")).toContain(
      "Does the change do what it says?",
    );
    const loaded = loadSkillsFromDir({ dir: result.skillPaths[0] as string, source: "test" });
    expect(loaded.diagnostics).toEqual([]);
    expect(loaded.skills.map((skill) => skill.name).sort()).toEqual([
      "already-tagged",
      "code-review",
      "multiline-desc",
    ]);
  });

  it("is safe to run again", async () => {
    const cwd = await copyFixture("agent-sources", "sample-repo");
    await stageSources({ cwd, providers: ["github"] });

    const second = await stageSources({ cwd, providers: ["github"] });

    expect(second.skillPaths).toHaveLength(1);
    expect(second.warnings).toHaveLength(1);
    expect(second.warnings[0]).toContain("no-description");
  });
});
