import { mkdir, readdir, readFile, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import { readEnvFile, writeEnvFile } from "./env-file.ts";

const { makeTempDir } = useTempDirs();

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

  it("removes the temp file and keeps the original when the rename fails", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "env");
    await mkdir(path); // renaming a file over a directory fails
    await expect(writeEnvFile(path, "A=1\n")).rejects.toThrow();
    expect(await readdir(dir)).toEqual(["env"]);
  });
});
