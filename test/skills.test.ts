import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseFrontmatter } from "@earendil-works/pi-coding-agent";
import { describe, expect, it } from "vitest";
import { findDocsProblems } from "./support/docs.ts";

const skillsRoot = resolve(import.meta.dirname, "..", "skills");

const REQUIRED_FILES = ["SKILL.md", "LICENSE"];
const OPTIONAL_DIRECTORIES = ["references", "scripts"];

/** The first line of each license text, keyed by the SPDX identifier a skill declares. */
const LICENSE_HEADINGS: Record<string, RegExp> = {
  MIT: /^MIT License$/,
  "Apache-2.0": /^Apache License$/,
};

const skillNames = (await readdir(skillsRoot, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

describe("skills", () => {
  it("contains at least one skill", () => {
    expect(skillNames.length).toBeGreaterThan(0);
  });

  describe.each(skillNames)("%s", (skillName) => {
    const skillDir = join(skillsRoot, skillName);

    it("contains only SKILL.md, LICENSE, references/ and scripts/", async () => {
      const entries = await readdir(skillDir, { withFileTypes: true });
      const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
      const directories = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);

      const missing = REQUIRED_FILES.filter((name) => !files.includes(name));
      const unexpectedFiles = files.filter((name) => !REQUIRED_FILES.includes(name));
      const unexpectedDirectories = directories.filter(
        (name) => !OPTIONAL_DIRECTORIES.includes(name),
      );
      const other = entries
        .filter((entry) => !entry.isFile() && !entry.isDirectory())
        .map((entry) => entry.name);

      expect({ missing, unexpectedFiles, unexpectedDirectories, other }).toEqual({
        missing: [],
        unexpectedFiles: [],
        unexpectedDirectories: [],
        other: [],
      });
    });

    describe("SKILL.md", () => {
      const readSkill = async () => readFile(join(skillDir, "SKILL.md"), "utf8");

      it("has valid frontmatter", async () => {
        const { frontmatter } = parseFrontmatter(await readSkill());

        expect(typeof frontmatter.name).toBe("string");
        expect(typeof frontmatter.description).toBe("string");
        expect(typeof frontmatter.license).toBe("string");
      });

      it("has a name that is valid and matches the directory", async () => {
        const { frontmatter } = parseFrontmatter(await readSkill());
        const name = String(frontmatter.name);

        expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(name.length).toBeLessThanOrEqual(64);
        expect(name).toBe(skillName);
      });

      it("has a description of 1 to 1024 characters", async () => {
        const { frontmatter } = parseFrontmatter(await readSkill());
        const description = String(frontmatter.description).trim();

        expect(description.length).toBeGreaterThan(0);
        expect(description.length).toBeLessThanOrEqual(1024);
      });

      it("only links to bundled files that exist", async () => {
        const { body } = parseFrontmatter(await readSkill());
        const links = new Set(
          body.match(/\b(?:references|scripts)\/[\w.-]+(?:\/[\w.-]+)*\.\w+/g) ?? [],
        );

        const missing: string[] = [];
        for (const link of links) {
          const exists = await readFile(join(skillDir, link)).then(
            () => true,
            () => false,
          );
          if (!exists) {
            missing.push(link);
          }
        }

        expect(missing).toEqual([]);
      });
    });

    it("is documented", async () => {
      expect(await findDocsProblems("skills", skillName)).toEqual([]);
    });

    it("has a LICENSE that matches the license in SKILL.md", async () => {
      const { frontmatter } = parseFrontmatter(await readFile(join(skillDir, "SKILL.md"), "utf8"));
      const license = String(frontmatter.license);
      const heading = LICENSE_HEADINGS[license];

      expect(heading, `Add "${license}" to LICENSE_HEADINGS in test/skills.test.ts`).toBeDefined();

      const text = await readFile(join(skillDir, "LICENSE"), "utf8");
      const firstLine = text.split("\n").find((line) => line.trim() !== "") ?? "";
      expect(firstLine.trim()).toMatch(heading as RegExp);
    });
  });
});
