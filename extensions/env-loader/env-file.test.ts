import { lstat, mkdir, open, readdir, readFile, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import { readEnvFile, writeEnvFile } from "./env-file.ts";

const { makeTempDir } = useTempDirs();

// Node does not export the file handle class, but every handle shares one prototype.
const probe = await open(import.meta.filename);
const fileHandlePrototype = Object.getPrototypeOf(probe) as { sync: () => Promise<void> };
await probe.close();

describe("readEnvFile", () => {
  it("returns the text", async () => {
    const path = join(await makeTempDir(), "env");
    await writeFile(path, "A=1\n");
    expect(await readEnvFile(path)).toBe("A=1\n");
  });

  it("returns undefined when the file does not exist", async () => {
    expect(await readEnvFile(join(await makeTempDir(), "env"))).toBeUndefined();
  });

  it("rethrows other errors", async () => {
    const dir = await makeTempDir();
    await expect(readEnvFile(dir)).rejects.toMatchObject({ code: "EISDIR" });
  });
});

describe("writeEnvFile", () => {
  it("creates the file and missing directories, readable by the owner only", async () => {
    const path = join(await makeTempDir(), "nested", "agent", "env");
    await writeEnvFile(path, "A=1\n");
    expect(await readFile(path, "utf8")).toBe("A=1\n");
    if (process.platform !== "win32") {
      expect((await stat(path)).mode & 0o777).toBe(0o600);
    }
  });

  it("replaces an existing file and tightens loose permissions", async () => {
    const path = join(await makeTempDir(), "env");
    await writeFile(path, "OLD=1\n", { mode: 0o644 });
    await writeEnvFile(path, "NEW=2\n");
    expect(await readFile(path, "utf8")).toBe("NEW=2\n");
    if (process.platform !== "win32") {
      expect((await stat(path)).mode & 0o777).toBe(0o600);
    }
  });

  it("leaves no temp files behind", async () => {
    const dir = await makeTempDir();
    await writeEnvFile(join(dir, "env"), "A=1\n");
    expect(await readdir(dir)).toEqual(["env"]);
  });

  it("writes through a symlink and keeps the link", async () => {
    const dir = await makeTempDir();
    const real = join(dir, "real");
    const link = join(dir, "env");
    await writeFile(real, "A=1\n");
    await symlink(real, link);
    await writeEnvFile(link, "B=2\n");
    expect(await readFile(real, "utf8")).toBe("B=2\n");
    expect((await stat(link)).isFile()).toBe(true);
    expect(await readdir(dir)).toEqual(["env", "real"]);
  });

  it("creates the target of a symlink that points at a missing file", async () => {
    const dir = await makeTempDir();
    const link = join(dir, "env");
    await symlink("real-env", link);
    await writeEnvFile(link, "B=2\n");
    expect(await readFile(join(dir, "real-env"), "utf8")).toBe("B=2\n");
    expect((await lstat(link)).isSymbolicLink()).toBe(true);
    expect(await readdir(dir)).toEqual(["env", "real-env"]);
  });

  it("follows a chain of symlinks, including one that dangles", async () => {
    const dir = await makeTempDir();
    await symlink("second", join(dir, "env"));
    await symlink("final", join(dir, "second"));
    await writeEnvFile(join(dir, "env"), "A=1\n");
    expect(await readFile(join(dir, "final"), "utf8")).toBe("A=1\n");
    expect((await lstat(join(dir, "env"))).isSymbolicLink()).toBe(true);
    expect((await lstat(join(dir, "second"))).isSymbolicLink()).toBe(true);
  });

  it("gives up on a loop of symlinks instead of following it forever", async () => {
    const dir = await makeTempDir();
    await symlink("b", join(dir, "a"));
    await symlink("a", join(dir, "b"));
    await expect(writeEnvFile(join(dir, "a"), "A=1\n")).rejects.toThrow();
    expect((await readdir(dir)).sort()).toEqual(["a", "b"]);
  });

  it("flushes the data to disk before it renames", async () => {
    const dir = await makeTempDir();
    const sync = vi.spyOn(fileHandlePrototype, "sync");
    await writeEnvFile(join(dir, "env"), "A=1\n");
    expect(sync).toHaveBeenCalledTimes(1);
    sync.mockRestore();
  });

  it("removes the temp file and keeps the original when the rename fails", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "env");
    await mkdir(path); // renaming a file over a directory fails
    await expect(writeEnvFile(path, "A=1\n")).rejects.toThrow();
    expect(await readdir(dir)).toEqual(["env"]);
  });
});
