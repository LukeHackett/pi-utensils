import { randomBytes } from "node:crypto";
import {
  cp,
  lstat,
  mkdir,
  readdir,
  readFile,
  readlink,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { dirname, join, sep } from "node:path";

const TEMPORARY_SUFFIX = ".tmp";

/** A temporary file younger than this may belong to another Pi instance that is still writing. */
const TEMPORARY_FILE_GRACE_MS = 60_000;

function temporaryName(path: string): string {
  return `${path}.${process.pid}.${randomBytes(4).toString("hex")}${TEMPORARY_SUFFIX}`;
}

/**
 * Writes a file so that a reader never sees it half written, and leaves it alone when it already
 * has the right content. Both matter when two Pi instances share one staging folder.
 */
export async function writeFileAtomic(path: string, content: string): Promise<void> {
  try {
    if ((await readFile(path, "utf8")) === content) {
      return;
    }
  } catch {
    // Missing or unreadable: write it.
  }
  await mkdir(dirname(path), { recursive: true });
  const temporary = temporaryName(path);
  try {
    await writeFile(temporary, content, "utf8");
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

/**
 * Makes `linkPath` a symbolic link to `target`, replacing whatever else is there. The new link is
 * created beside the old one and renamed into place, so there is never a moment with no link.
 */
export async function ensureSymlink(target: string, linkPath: string): Promise<void> {
  try {
    if ((await readlink(linkPath)) === target) {
      return;
    }
  } catch {
    // Not a link, or missing: create it.
  }
  await mkdir(dirname(linkPath), { recursive: true });
  const type = (await stat(target)).isDirectory() ? "dir" : "file";
  const temporary = temporaryName(linkPath);
  await symlink(target, temporary, type);
  try {
    try {
      await rename(temporary, linkPath);
    } catch {
      // A real file or folder is in the way. `rm` unlinks a symbolic link without following it, so
      // the original a link points at is never touched.
      await rm(linkPath, { recursive: true, force: true });
      await rename(temporary, linkPath);
    }
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

/** Error codes that mean a symbolic link cannot be made here, as opposed to something being wrong. */
const SYMLINK_UNAVAILABLE = new Set(["EPERM", "EACCES", "ENOTSUP", "EOPNOTSUPP", "UNKNOWN"]);

/**
 * Links `linkPath` to `target`, or copies `target` there when the file system will not allow
 * symbolic links (for example on Windows without developer mode). A copy is refreshed on each call.
 */
export async function linkOrCopy(target: string, linkPath: string): Promise<void> {
  try {
    await ensureSymlink(target, linkPath);
  } catch (error) {
    if (
      !(error instanceof Error && "code" in error && SYMLINK_UNAVAILABLE.has(String(error.code)))
    ) {
      throw error;
    }
    await rm(linkPath, { recursive: true, force: true });
    await cp(target, linkPath, { recursive: true });
  }
}

/**
 * Removes everything in `dir` whose name is not in `keep`. Does nothing when `dir` does not exist.
 * Refuses to act outside `root`, so a bug elsewhere cannot delete unrelated files. Recent temporary
 * files are left alone because another run may be about to rename them into place.
 */
export async function pruneDirectory(root: string, dir: string, keep: Set<string>): Promise<void> {
  if (dir !== root && !dir.startsWith(`${root}${sep}`)) {
    throw new Error(`Refusing to prune ${dir}: it is outside ${root}`);
  }
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return;
  }
  await Promise.all(
    names
      .filter((name) => !keep.has(name))
      .map(async (name) => {
        const path = join(dir, name);
        if (name.endsWith(TEMPORARY_SUFFIX) && (await isRecent(path))) {
          return;
        }
        await rm(path, { recursive: true, force: true });
      }),
  );
}

async function isRecent(path: string): Promise<boolean> {
  try {
    return Date.now() - (await lstat(path)).mtimeMs < TEMPORARY_FILE_GRACE_MS;
  } catch {
    return false;
  }
}
