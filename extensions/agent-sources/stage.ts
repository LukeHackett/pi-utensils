import type { Dirent } from "node:fs";
import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { join, posix } from "node:path";
import { CONFIG_DIR_NAME } from "@earendil-works/pi-coding-agent";
import { linkOrCopy, pruneDirectory, writeFileAtomic } from "./files.ts";
import { type TagResult, tagPromptFile, tagSkillFile } from "./frontmatter.ts";
import { PROVIDERS, type Provider, type ProviderId } from "./providers.ts";

export interface StageOptions {
  /** Directory Pi was started in. Provider folders are looked up directly under it. */
  cwd: string;
  /** Enabled providers, in precedence order. */
  providers: ProviderId[];
}

export interface StageResult {
  /** Folders of staged skills, in provider order. Providers with no skills are left out. */
  skillPaths: string[];
  /** Folders of staged prompts, in provider order. Providers with no prompts are left out. */
  promptPaths: string[];
  warnings: string[];
}

/** Where rewritten copies are written: `<cwd>/<config dir>/.cache/pi-utensils`. */
export function stagingRoot(cwd: string): string {
  return join(cwd, CONFIG_DIR_NAME, ".cache", "pi-utensils");
}

/** The staging folder itself cannot be used, so nothing can be staged at all. */
export class StagingFolderError extends Error {
  constructor(path: string, cause: unknown) {
    super(`Could not write to ${path}: ${errorText(cause)}`, { cause });
    this.name = "StagingFolderError";
  }
}

interface StageContext {
  cwd: string;
  root: string;
  warnings: string[];
  /** Which file first claimed each skill name and prompt command, so later clashes are skipped. */
  claimed: { skills: Map<string, string>; prompts: Map<string, string> };
  /** Creates the staging folder, and the `.gitignore` inside it, the first time it is needed. */
  ensureRoot: () => Promise<void>;
}

/** What staging one kind of resource for one provider produced. */
interface Staged {
  /** The folder to hand to Pi, or undefined when nothing was staged. */
  path: string | undefined;
  /** Whether the folder holds anything, including copies kept from an earlier run. */
  hasFiles: boolean;
}

/**
 * Copies each enabled provider's skills and prompts into the staging folder with their descriptions
 * tagged, and returns the folders Pi should load. Repository files are only ever read.
 */
export async function stageSources(options: StageOptions): Promise<StageResult> {
  const root = stagingRoot(options.cwd);
  const warnings: string[] = [];
  let rootReady = false;
  const ctx: StageContext = {
    cwd: options.cwd,
    root,
    warnings,
    claimed: { skills: new Map(), prompts: new Map() },
    ensureRoot: async () => {
      if (!rootReady) {
        try {
          // The cache ignores itself, so nobody has to edit their .gitignore.
          await writeFileAtomic(join(root, ".gitignore"), "*\n");
        } catch (error) {
          throw new StagingFolderError(root, error);
        }
        rootReady = true;
      }
    },
  };

  const skillPaths: string[] = [];
  const promptPaths: string[] = [];
  const keepAtRoot = new Set<string>([".gitignore"]);

  for (const id of options.providers) {
    const provider: Provider = PROVIDERS[id];
    const keepForProvider = new Set<string>();

    const skills = await stageSkills(ctx, provider);
    if (skills.path) skillPaths.push(skills.path);
    if (skills.hasFiles) keepForProvider.add("skills");

    const prompts = await stagePrompts(ctx, provider);
    if (prompts.path) promptPaths.push(prompts.path);
    if (prompts.hasFiles) keepForProvider.add("prompts");

    if (keepForProvider.size > 0) keepAtRoot.add(provider.id);
    await pruneDirectory(root, join(root, provider.id), keepForProvider);
  }

  // Remove what earlier runs staged for providers that are no longer enabled or have nothing now.
  await pruneDirectory(root, root, keepAtRoot);

  return { skillPaths, promptPaths, warnings };
}

async function stageSkills(ctx: StageContext, provider: Provider): Promise<Staged> {
  const sourceDir = join(ctx.cwd, provider.skillsDir);
  const stagedDir = join(ctx.root, provider.id, "skills");
  const staged = new Set<string>();
  const retained = new Set<string>();

  for (const name of await listFolders(sourceDir)) {
    const shownPath = posix.join(provider.skillsDir, name, "SKILL.md");
    try {
      if (await stageSkill(ctx, provider, name, join(sourceDir, name), stagedDir, shownPath)) {
        staged.add(name);
      }
    } catch (error) {
      if (error instanceof StagingFolderError) throw error;
      ctx.warnings.push(`Skipped ${shownPath}: ${errorText(error)}`);
      // Leave any earlier staged copy where it is. A failure here may be a clash with another Pi
      // instance, and deleting its work would make things worse.
      retained.add(name);
    }
  }

  const keep = new Set([...staged, ...retained]);
  await pruneDirectory(ctx.root, stagedDir, keep);
  return { path: staged.size > 0 ? stagedDir : undefined, hasFiles: keep.size > 0 };
}

/** Returns true when the skill was staged. */
async function stageSkill(
  ctx: StageContext,
  provider: Provider,
  name: string,
  skillDir: string,
  stagedSkillsDir: string,
  shownPath: string,
): Promise<boolean> {
  const content = await readIfPresent(join(skillDir, "SKILL.md"));
  if (content === undefined) {
    return false;
  }

  const tagged = tagSkillFile(content, provider.id);
  if (!tagged.ok) {
    ctx.warnings.push(`Skipped ${shownPath}: ${tagged.reason}`);
    return false;
  }

  if (isClash(ctx, ctx.claimed.skills, tagged.name ?? name, "skill", shownPath, provider)) {
    return false;
  }

  await ctx.ensureRoot();
  const stagedDir = join(stagedSkillsDir, name);
  await writeFileAtomic(join(stagedDir, "SKILL.md"), tagged.content);

  // Link everything else (scripts, references, assets) so relative paths in the skill keep working.
  const realSkillDir = await realpath(skillDir);
  const siblings = (await readdir(skillDir)).filter((entry) => entry !== "SKILL.md");
  for (const sibling of siblings) {
    await linkOrCopy(join(realSkillDir, sibling), join(stagedDir, sibling));
  }
  await pruneDirectory(ctx.root, stagedDir, new Set(["SKILL.md", ...siblings]));
  return true;
}

async function stagePrompts(ctx: StageContext, provider: Provider): Promise<Staged> {
  const { dir, suffix } = provider.prompts;
  const sourceDir = join(ctx.cwd, dir);
  const stagedDir = join(ctx.root, provider.id, "prompts");
  const staged = new Set<string>();
  const retained = new Set<string>();

  for (const fileName of await listFiles(sourceDir, suffix)) {
    // `review.prompt.md` becomes the command `/review`, so the staged file is `review.md`.
    const command = fileName.slice(0, -suffix.length);
    const shownPath = posix.join(dir, fileName);
    try {
      const content = await readIfPresent(join(sourceDir, fileName));
      if (content === undefined) continue;

      const tagged: TagResult = tagPromptFile(content, provider.id);
      if (!tagged.ok) {
        ctx.warnings.push(`Skipped ${shownPath}: ${tagged.reason}`);
        continue;
      }
      if (isClash(ctx, ctx.claimed.prompts, command, "prompt", shownPath, provider)) continue;

      await ctx.ensureRoot();
      await writeFileAtomic(join(stagedDir, `${command}.md`), tagged.content);
      staged.add(`${command}.md`);
    } catch (error) {
      if (error instanceof StagingFolderError) throw error;
      ctx.warnings.push(`Skipped ${shownPath}: ${errorText(error)}`);
      retained.add(`${command}.md`);
    }
  }

  const keep = new Set([...staged, ...retained]);
  await pruneDirectory(ctx.root, stagedDir, keep);
  return { path: staged.size > 0 ? stagedDir : undefined, hasFiles: keep.size > 0 };
}

/**
 * Claims `name` for `shownPath`. When an earlier file already claimed it, warns, naming both files,
 * and returns true so the caller skips this one. Pi would also keep only the first and warn, but it
 * would point at the staged copies instead of the files in the repository.
 */
function isClash(
  ctx: StageContext,
  claims: Map<string, string>,
  name: string,
  kind: "skill" | "prompt",
  shownPath: string,
  provider: Provider,
): boolean {
  const winner = claims.get(name);
  if (winner === undefined) {
    claims.set(name, shownPath);
    return false;
  }
  const what = kind === "skill" ? `a skill named "${name}"` : `a prompt named "/${name}"`;
  ctx.warnings.push(
    `Skipped ${shownPath} (${provider.id}): ${what} is already provided by ${winner}, which comes first in your providers list`,
  );
  return true;
}

/** Names of the folders directly inside `dir`, following symbolic links, in a stable order. */
async function listFolders(dir: string): Promise<string[]> {
  return listEntries(dir, (entry) => entry.isDirectory(), isFolder);
}

/**
 * Names of the files directly inside `dir` that end with `suffix` and have something in front of
 * it, following symbolic links, in a stable order.
 */
async function listFiles(dir: string, suffix: string): Promise<string[]> {
  const names = await listEntries(dir, (entry) => entry.isFile(), isFile);
  return names.filter((name) => name.endsWith(suffix) && name.length > suffix.length);
}

async function listEntries(
  dir: string,
  isWanted: (entry: Dirent) => boolean,
  isWantedLink: (path: string) => Promise<boolean>,
): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const names: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") {
      continue;
    }
    if (
      isWanted(entry) ||
      (entry.isSymbolicLink() && (await isWantedLink(join(dir, entry.name))))
    ) {
      names.push(entry.name);
    }
  }
  return names.sort();
}

async function isFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/** Reads a text file, returning undefined when it has disappeared or is not there. */
async function readIfPresent(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error.code === "ENOENT" || error.code === "ENOTDIR")
    ) {
      return undefined;
    }
    throw error;
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
