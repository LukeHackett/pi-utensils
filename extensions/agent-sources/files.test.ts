import {
  lstat,
  mkdir,
  readdir,
  readFile,
  readlink,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import { ensureSymlink, linkOrCopy, pruneDirectory, writeFileAtomic } from "./files.ts";

const { makeTempDir } = useTempDirs();

describe("writeFileAtomic", () => {
  it("creates the file and any missing folders", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "a", "b", "file.txt");

    await writeFileAtomic(path, "hello");

    expect(await readFile(path, "utf8")).toBe("hello");
  });

  it("replaces different content", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "file.txt");
    await writeFile(path, "old");

    await writeFileAtomic(path, "new");

    expect(await readFile(path, "utf8")).toBe("new");
  });

  it("does not touch a file that already has the right content", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "file.txt");
    await writeFile(path, "same");
    const before = (await lstat(path)).mtimeMs;
    await new Promise((resolve) => setTimeout(resolve, 20));

    await writeFileAtomic(path, "same");

    expect((await lstat(path)).mtimeMs).toBe(before);
  });

  it("leaves no temporary files behind", async () => {
    const dir = await makeTempDir();

    await Promise.all(Array.from({ length: 8 }, () => writeFileAtomic(join(dir, "f.txt"), "x")));

    expect(await readdir(dir)).toEqual(["f.txt"]);
  });

  it("cleans up and rethrows when the file cannot be written", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "taken");
    await mkdir(path);
    await writeFile(join(path, "child"), "x");

    await expect(writeFileAtomic(path, "content")).rejects.toThrow();

    expect((await readdir(dir)).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });
});

describe("ensureSymlink", () => {
  it("links to a file", async () => {
    const dir = await makeTempDir();
    const target = join(dir, "target.txt");
    await writeFile(target, "content");

    await ensureSymlink(target, join(dir, "link.txt"));

    expect(await readlink(join(dir, "link.txt"))).toBe(target);
    expect(await readFile(join(dir, "link.txt"), "utf8")).toBe("content");
  });

  it("links to a folder and creates missing parent folders", async () => {
    const dir = await makeTempDir();
    const target = join(dir, "folder");
    await mkdir(target);
    await writeFile(join(target, "inner.txt"), "inner");

    await ensureSymlink(target, join(dir, "nested", "link"));

    expect(await readFile(join(dir, "nested", "link", "inner.txt"), "utf8")).toBe("inner");
  });

  it("repoints a link that goes somewhere else", async () => {
    const dir = await makeTempDir();
    const first = join(dir, "first.txt");
    const second = join(dir, "second.txt");
    await writeFile(first, "1");
    await writeFile(second, "2");
    await symlink(first, join(dir, "link.txt"));

    await ensureSymlink(second, join(dir, "link.txt"));

    expect(await readlink(join(dir, "link.txt"))).toBe(second);
  });

  it("replaces a real file in the way without touching the link's target", async () => {
    const dir = await makeTempDir();
    const target = join(dir, "target.txt");
    await writeFile(target, "keep me");
    await writeFile(join(dir, "link.txt"), "in the way");

    await ensureSymlink(target, join(dir, "link.txt"));

    expect((await lstat(join(dir, "link.txt"))).isSymbolicLink()).toBe(true);
    expect(await readFile(target, "utf8")).toBe("keep me");
  });

  it("leaves an existing correct link alone", async () => {
    const dir = await makeTempDir();
    const target = join(dir, "target.txt");
    await writeFile(target, "x");
    await ensureSymlink(target, join(dir, "link.txt"));
    const before = (await lstat(join(dir, "link.txt"))).ino;

    await ensureSymlink(target, join(dir, "link.txt"));

    expect((await lstat(join(dir, "link.txt"))).ino).toBe(before);
  });
});

describe("linkOrCopy", () => {
  it("makes a symbolic link when the file system allows it", async () => {
    const dir = await makeTempDir();
    await writeFile(join(dir, "source.txt"), "content");

    await linkOrCopy(join(dir, "source.txt"), join(dir, "link.txt"));

    expect((await lstat(join(dir, "link.txt"))).isSymbolicLink()).toBe(true);
  });

  it("reports an error that is not about symbolic links instead of copying", async () => {
    const dir = await makeTempDir();

    await expect(linkOrCopy(join(dir, "missing"), join(dir, "link"))).rejects.toThrow("ENOENT");
  });
});

describe("pruneDirectory", () => {
  it("leaves a recent temporary file alone, because another run may be about to use it", async () => {
    const root = await makeTempDir();
    await writeFile(join(root, "file.txt.123.abcd.tmp"), "in flight");

    await pruneDirectory(root, root, new Set());

    expect(await readdir(root)).toEqual(["file.txt.123.abcd.tmp"]);
  });

  it("removes a temporary file that has been abandoned", async () => {
    const root = await makeTempDir();
    const path = join(root, "file.txt.123.abcd.tmp");
    await writeFile(path, "abandoned");
    const longAgo = new Date(Date.now() - 10 * 60_000);
    await utimes(path, longAgo, longAgo);

    await pruneDirectory(root, root, new Set());

    expect(await readdir(root)).toEqual([]);
  });

  it("removes entries that are not in the keep list", async () => {
    const root = await makeTempDir();
    await mkdir(join(root, "keep"));
    await mkdir(join(root, "drop", "deep"), { recursive: true });
    await writeFile(join(root, "drop.txt"), "x");

    await pruneDirectory(root, root, new Set(["keep"]));

    expect(await readdir(root)).toEqual(["keep"]);
  });

  it("removes a symbolic link without deleting what it points at", async () => {
    const root = await makeTempDir();
    const outside = await makeTempDir();
    await writeFile(join(outside, "precious.txt"), "precious");
    await symlink(outside, join(root, "link"), "dir");

    await pruneDirectory(root, root, new Set());

    expect(await readdir(root)).toEqual([]);
    expect(await readFile(join(outside, "precious.txt"), "utf8")).toBe("precious");
  });

  it("does nothing when the folder does not exist", async () => {
    const root = await makeTempDir();

    await expect(pruneDirectory(root, join(root, "missing"), new Set())).resolves.toBeUndefined();
  });

  it("refuses to prune outside the root", async () => {
    const root = await makeTempDir();
    const outside = await makeTempDir();
    await writeFile(join(outside, "file.txt"), "x");

    await expect(pruneDirectory(root, outside, new Set())).rejects.toThrow("outside");
    expect(await readdir(outside)).toEqual(["file.txt"]);
  });

  it("refuses a sibling whose name only starts like the root", async () => {
    const parent = await makeTempDir();
    const root = join(parent, "cache");
    const lookalike = join(parent, "cache-other");
    await mkdir(root);
    await mkdir(lookalike);

    await expect(pruneDirectory(root, lookalike, new Set())).rejects.toThrow("outside");
  });
});
