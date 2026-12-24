import { randomBytes } from "node:crypto";
import { lstat, mkdir, open, readFile, readlink, realpath, rename, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";

/** Reads the env file, or returns undefined when it does not exist. */
export async function readEnvFile(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

const MAX_LINK_DEPTH = 16;

/**
 * Follows symlinks to the file that holds the content, including links whose target does not exist
 * yet, so that writing creates the target and the link stays a link.
 */
async function resolveTarget(path: string, depth = 0): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  try {
    if (depth < MAX_LINK_DEPTH && (await lstat(path)).isSymbolicLink()) {
      return await resolveTarget(resolve(dirname(path), await readlink(path)), depth + 1);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  return path;
}

/**
 * Replaces the env file in one step. The text goes to a private temp file next to it, is flushed
 * to disk, and is then renamed over it, so a crash never leaves a half-written or empty file. The
 * result is readable by the owner only. A symlinked env file stays a symlink.
 */
export async function writeEnvFile(path: string, text: string): Promise<void> {
  const target = await resolveTarget(path);
  await mkdir(dirname(target), { recursive: true, mode: 0o700 });
  const temp = `${target}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    const handle = await open(temp, "wx", 0o600);
    try {
      await handle.writeFile(text);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, target);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}
