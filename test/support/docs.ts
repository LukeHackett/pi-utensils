import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const DOCS_ROOT = resolve(import.meta.dirname, "..", "..", "docs");

/** The kinds of package content that have a page of their own in `docs/`. */
export type DocsKind = "extensions" | "prompts" | "skills";

/** Reads a text file, or returns `undefined` when it does not exist. */
async function readIfExists(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

/**
 * Lists what is missing from the documentation of one extension, prompt, or skill. The item needs a
 * non-empty `docs/<kind>/<name>/README.md`, and a link to it from the index at
 * `docs/<kind>/README.md`. An empty result means the item is documented.
 */
export async function findDocsProblems(kind: DocsKind, name: string): Promise<string[]> {
  const problems: string[] = [];

  const page = await readIfExists(join(DOCS_ROOT, kind, name, "README.md"));
  if (page === undefined) {
    problems.push(`docs/${kind}/${name}/README.md does not exist`);
  } else if (page.trim() === "") {
    problems.push(`docs/${kind}/${name}/README.md is empty`);
  }

  const index = await readIfExists(join(DOCS_ROOT, kind, "README.md"));
  if (index === undefined) {
    problems.push(`docs/${kind}/README.md does not exist`);
  } else if (!index.includes(`](./${name}/README.md)`)) {
    problems.push(`docs/${kind}/README.md does not link to ./${name}/README.md`);
  }

  return problems;
}
