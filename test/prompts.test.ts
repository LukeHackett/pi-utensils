import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseFrontmatter } from "@earendil-works/pi-coding-agent";
import { describe, expect, it } from "vitest";
import { findDocsProblems } from "./support/docs.ts";

const promptsRoot = resolve(import.meta.dirname, "..", "prompts");

/** Pi rejects descriptions longer than this. */
const MAX_DESCRIPTION_LENGTH = 1024;

/**
 * The argument placeholders Pi expands in a prompt body: positional arguments, `$@`, `$ARGUMENTS`,
 * defaults such as `${1:-text}`, and slices such as `${@:2}`. Pi replaces them everywhere in the
 * file and has no escape character, so any match must be deliberate. This mirrors Pi's own pattern.
 */
const PLACEHOLDER = /\$\{(?:\d+|ARGUMENTS|@):-[^}]*\}|\$\{@:\d+(?::\d+)?\}|\$(?:ARGUMENTS|@|\d+)/g;

/** Returns the line number of every code fence that is opened and never closed. */
function findUnclosedFences(markdown: string): number[] {
  const unclosed: number[] = [];
  let open: { length: number; line: number } | undefined;
  for (const [index, text] of markdown.split("\n").entries()) {
    const match = /^ {0,3}(`{3,})(.*)$/.exec(text);
    if (!match) {
      continue;
    }
    const length = (match[1] as string).length;
    const rest = match[2] as string;
    if (!open) {
      open = { length, line: index + 1 };
    } else if (length >= open.length && rest.trim() === "") {
      open = undefined;
    }
  }
  if (open) {
    unclosed.push(open.line);
  }
  return unclosed;
}

// Dotfiles such as `.gitkeep` and `.DS_Store` are not prompts, and Pi ignores them.
const entries = (await readdir(promptsRoot, { withFileTypes: true })).filter(
  (entry) => !entry.name.startsWith("."),
);
const promptFiles = entries
  .filter((entry) => entry.isFile())
  .map((entry) => entry.name)
  .sort();

describe("prompts", () => {
  it("contains at least one prompt", () => {
    expect(promptFiles.length).toBeGreaterThan(0);
  });

  it("contains only Markdown files, directly in the prompts folder", () => {
    // Pi loads only the direct `.md` children of a prompt folder.
    const directories = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    const notMarkdown = promptFiles.filter((name) => !name.endsWith(".md"));
    expect({ directories, notMarkdown }).toEqual({ directories: [], notMarkdown: [] });
  });

  it("does not use the .prompt.md extension", () => {
    // Pi names the command after the file without `.md`, so `x.prompt.md` becomes `/x.prompt`.
    expect(promptFiles.filter((name) => name.endsWith(".prompt.md"))).toEqual([]);
  });

  describe.each(promptFiles.filter((name) => name.endsWith(".md")))("%s", (fileName) => {
    const promptName = fileName.replace(/\.md$/, "");
    const readPrompt = async () => readFile(join(promptsRoot, fileName), "utf8");

    it("has valid frontmatter", async () => {
      const { frontmatter } = parseFrontmatter(await readPrompt());
      expect(typeof frontmatter.name).toBe("string");
      expect(typeof frontmatter.description).toBe("string");
      expect(typeof frontmatter.license).toBe("string");
      if (frontmatter["argument-hint"] !== undefined) {
        expect(typeof frontmatter["argument-hint"]).toBe("string");
      }
    });

    it("has a name that is valid and matches the file name", async () => {
      const { frontmatter } = parseFrontmatter(await readPrompt());
      const name = String(frontmatter.name);
      expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(name.length).toBeLessThanOrEqual(64);
      // The file name is the command name, so the declared name must agree with it.
      expect(name).toBe(promptName);
    });

    it("has a description of 1 to 1024 characters", async () => {
      const { frontmatter } = parseFrontmatter(await readPrompt());
      const description = String(frontmatter.description).trim();
      expect(description.length).toBeGreaterThan(0);
      expect(description.length).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
    });

    it("has an argument-hint exactly when the body uses argument placeholders", async () => {
      const { frontmatter, body } = parseFrontmatter(await readPrompt());
      const placeholders = body.match(PLACEHOLDER) ?? [];
      const hint = frontmatter["argument-hint"];
      expect({ usesPlaceholders: placeholders.length > 0, hasHint: hint !== undefined }).toEqual({
        usesPlaceholders: hint !== undefined,
        hasHint: placeholders.length > 0,
      });
    });

    it("has no unfinished placeholder text", async () => {
      const { body } = parseFrontmatter(await readPrompt());
      expect(body).not.toMatch(/\[To be filled in /i);
      expect(body).not.toMatch(/<!-- TO FILL IN/);
    });

    it("is documented", async () => {
      expect(await findDocsProblems("prompts", promptName)).toEqual([]);
    });

    it("closes every code fence", async () => {
      const { body } = parseFrontmatter(await readPrompt());
      expect(findUnclosedFences(body)).toEqual([]);
    });
  });
});
