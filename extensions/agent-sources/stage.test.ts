import {
  chmod,
  lstat,
  mkdir,
  readdir,
  readFile,
  readlink,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import {
  CONFIG_DIR_NAME,
  loadSkillsFromDir,
  parseFrontmatter,
} from "@earendil-works/pi-coding-agent";
import { describe, expect, it } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import { StagingFolderError, stageSources, stagingRoot } from "./stage.ts";

const { makeTempDir, copyFixture } = useTempDirs();

const sampleRepo = () => copyFixture("agent-sources", "sample-repo");

async function writeSkill(cwd: string, dir: string, name: string, body: string) {
  await mkdir(join(cwd, dir, name), { recursive: true });
  await writeFile(join(cwd, dir, name, "SKILL.md"), body);
}

async function listing(dir: string): Promise<string[]> {
  return (await readdir(dir)).sort();
}

describe("stageSources: skills", () => {
  it("stages each enabled provider's skills under its own folder, in provider order", async () => {
    const cwd = await sampleRepo();

    const result = await stageSources({ cwd, providers: ["opencode", "github", "devin"] });

    const root = stagingRoot(cwd);
    expect(result.skillPaths).toEqual([
      join(root, "opencode", "skills"),
      join(root, "github", "skills"),
      join(root, "devin", "skills"),
    ]);
    // `code-review` exists in both github and opencode, and opencode is listed first here.
    expect(await listing(join(root, "github", "skills"))).toEqual([
      "already-tagged",
      "multiline-desc",
    ]);
    expect(await listing(join(root, "opencode", "skills"))).toEqual([
      "code-review",
      "explain-code",
    ]);
    expect(await listing(join(root, "devin", "skills"))).toEqual(["release"]);
  });

  it("tags the description with the provider and keeps the rest of the skill", async () => {
    const cwd = await sampleRepo();

    await stageSources({ cwd, providers: ["github"] });

    const staged = await readFile(
      join(stagingRoot(cwd), "github", "skills", "code-review", "SKILL.md"),
      "utf8",
    );
    const { frontmatter, body } = parseFrontmatter(staged);
    expect(frontmatter.name).toBe("code-review");
    expect(frontmatter.description).toBe(
      "[github] Review a change for correctness, security and style. Use when asked to review code.",
    );
    expect(body).toContain("Read `references/checklist.md` first");
  });

  it("does not tag a description that already has its tag", async () => {
    const cwd = await sampleRepo();

    await stageSources({ cwd, providers: ["github"] });

    const staged = await readFile(
      join(stagingRoot(cwd), "github", "skills", "already-tagged", "SKILL.md"),
      "utf8",
    );
    expect(parseFrontmatter(staged).frontmatter.description).toBe(
      "[github] A skill whose description already carries its tag.",
    );
  });

  it("flattens a multi-line description into one tagged line", async () => {
    const cwd = await sampleRepo();

    await stageSources({ cwd, providers: ["github"] });

    const staged = await readFile(
      join(stagingRoot(cwd), "github", "skills", "multiline-desc", "SKILL.md"),
      "utf8",
    );
    expect(parseFrontmatter(staged).frontmatter.description).toBe(
      "[github] Summarise a pull request for reviewers. Use when asked for a PR summary or release note.",
    );
  });

  it("links the rest of the skill folder so relative paths keep working", async () => {
    const cwd = await sampleRepo();

    await stageSources({ cwd, providers: ["github"] });

    const stagedSkill = join(stagingRoot(cwd), "github", "skills", "code-review");
    expect(await listing(stagedSkill)).toEqual(["SKILL.md", "references", "scripts"]);
    expect((await lstat(join(stagedSkill, "references"))).isSymbolicLink()).toBe(true);
    expect(await readFile(join(stagedSkill, "references", "checklist.md"), "utf8")).toContain(
      "Does the change do what it says?",
    );
    expect(await readlink(join(stagedSkill, "scripts"))).toContain(
      join(".github", "skills", "code-review", "scripts"),
    );
  });

  it("never changes the repository's own files", async () => {
    const cwd = await sampleRepo();
    const original = await readFile(
      join(cwd, ".github", "skills", "code-review", "SKILL.md"),
      "utf8",
    );

    await stageSources({ cwd, providers: ["github", "opencode", "devin"] });

    expect(await readFile(join(cwd, ".github", "skills", "code-review", "SKILL.md"), "utf8")).toBe(
      original,
    );
    expect(original).not.toContain("[github]");
  });

  it("skips folders without a SKILL.md silently", async () => {
    const cwd = await sampleRepo();

    const result = await stageSources({ cwd, providers: ["github"] });

    expect(await listing(join(stagingRoot(cwd), "github", "skills"))).not.toContain(
      "no-skill-file",
    );
    expect(result.warnings.join("\n")).not.toContain("no-skill-file");
  });

  it("skips a skill without a description and says why", async () => {
    const cwd = await sampleRepo();

    const result = await stageSources({ cwd, providers: ["github"] });

    expect(await listing(join(stagingRoot(cwd), "github", "skills"))).not.toContain(
      "no-description",
    );
    expect(result.warnings).toEqual([
      "Skipped .github/skills/no-description/SKILL.md: it has no description",
    ]);
  });

  it("skips a skill with malformed YAML and keeps the others", async () => {
    const cwd = await sampleRepo();

    const result = await stageSources({ cwd, providers: ["devin"] });

    expect(await listing(join(stagingRoot(cwd), "devin", "skills"))).toEqual(["release"]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("Skipped .devin/skills/bad-yaml/SKILL.md");
    expect(result.warnings[0]).toContain("not valid YAML");
  });

  it("is silent when a provider has no skills folder", async () => {
    const cwd = await makeTempDir();

    const result = await stageSources({ cwd, providers: ["github", "opencode", "devin"] });

    expect(result).toEqual({ skillPaths: [], promptPaths: [], warnings: [] });
  });

  it("writes nothing at all when no provider is enabled", async () => {
    const cwd = await sampleRepo();

    const result = await stageSources({ cwd, providers: [] });

    expect(result).toEqual({ skillPaths: [], promptPaths: [], warnings: [] });
    await expect(lstat(stagingRoot(cwd))).rejects.toThrow();
  });

  it("only looks directly under the launch directory, not in parent folders", async () => {
    const parent = await sampleRepo();
    const cwd = join(parent, "packages", "app");
    await mkdir(cwd, { recursive: true });

    const result = await stageSources({ cwd, providers: ["github", "opencode", "devin"] });

    expect(result.skillPaths).toEqual([]);
  });

  it("only looks one level inside a provider's skills folder", async () => {
    const cwd = await makeTempDir();
    await writeSkill(
      cwd,
      ".github/skills/group",
      "nested",
      "---\ndescription: Nested.\n---\nBody\n",
    );

    const result = await stageSources({ cwd, providers: ["github"] });

    expect(result.skillPaths).toEqual([]);
  });

  it("ignores hidden folders and node_modules", async () => {
    const cwd = await makeTempDir();
    await writeSkill(cwd, ".github/skills", ".hidden", "---\ndescription: Hidden.\n---\nBody\n");
    await writeSkill(cwd, ".github/skills", "node_modules", "---\ndescription: Deps.\n---\nBody\n");
    await writeSkill(cwd, ".github/skills", "visible", "---\ndescription: Visible.\n---\nBody\n");

    await stageSources({ cwd, providers: ["github"] });

    expect(await listing(join(stagingRoot(cwd), "github", "skills"))).toEqual(["visible"]);
  });

  it("follows a skill folder that is a symbolic link", async () => {
    const cwd = await makeTempDir();
    const elsewhere = await makeTempDir();
    await writeFile(join(elsewhere, "SKILL.md"), "---\ndescription: Linked.\n---\nBody\n");
    await mkdir(join(cwd, ".github", "skills"), { recursive: true });
    await symlink(elsewhere, join(cwd, ".github", "skills", "linked"), "dir");

    await stageSources({ cwd, providers: ["github"] });

    const staged = await readFile(
      join(stagingRoot(cwd), "github", "skills", "linked", "SKILL.md"),
      "utf8",
    );
    expect(parseFrontmatter(staged).frontmatter.description).toBe("[github] Linked.");
  });

  it("ignores a broken symbolic link where a skill folder should be", async () => {
    const cwd = await makeTempDir();
    await mkdir(join(cwd, ".github", "skills"), { recursive: true });
    await symlink(join(cwd, "does-not-exist"), join(cwd, ".github", "skills", "broken"), "dir");

    const result = await stageSources({ cwd, providers: ["github"] });

    expect(result).toEqual({ skillPaths: [], promptPaths: [], warnings: [] });
  });

  it("handles a SKILL.md with Windows line endings and a byte order mark", async () => {
    const cwd = await makeTempDir();
    await writeSkill(
      cwd,
      ".github/skills",
      "windows",
      "\uFEFF---\r\nname: windows\r\ndescription: From Windows.\r\n---\r\n\r\n# Windows\r\n",
    );

    await stageSources({ cwd, providers: ["github"] });

    const staged = await readFile(
      join(stagingRoot(cwd), "github", "skills", "windows", "SKILL.md"),
      "utf8",
    );
    expect(parseFrontmatter(staged).frontmatter.description).toBe("[github] From Windows.");
  });

  it("warns and continues when one skill cannot be read", async () => {
    const cwd = await makeTempDir();
    await writeSkill(cwd, ".github/skills", "good", "---\ndescription: Good.\n---\nBody\n");
    // A folder named SKILL.md cannot be read as a file.
    await mkdir(join(cwd, ".github", "skills", "broken", "SKILL.md"), { recursive: true });

    const result = await stageSources({ cwd, providers: ["github"] });

    expect(await listing(join(stagingRoot(cwd), "github", "skills"))).toEqual(["good"]);
    expect(result.warnings).toEqual([
      expect.stringContaining("Skipped .github/skills/broken/SKILL.md"),
    ]);
  });

  it("truncates a description that would pass Pi's limit", async () => {
    const cwd = await makeTempDir();
    await writeSkill(
      cwd,
      ".github/skills",
      "long",
      `---\ndescription: ${"z".repeat(3000)}\n---\nBody\n`,
    );

    await stageSources({ cwd, providers: ["github"] });

    const staged = await readFile(
      join(stagingRoot(cwd), "github", "skills", "long", "SKILL.md"),
      "utf8",
    );
    expect(String(parseFrontmatter(staged).frontmatter.description)).toHaveLength(1024);
  });
});

async function writePrompt(cwd: string, dir: string, fileName: string, body: string) {
  await mkdir(join(cwd, dir), { recursive: true });
  await writeFile(join(cwd, dir, fileName), body);
}

const isRoot = process.getuid?.() === 0;

describe("stageSources: prompts", () => {
  it("stages each enabled provider's prompts under its own folder, in provider order", async () => {
    const cwd = await sampleRepo();

    const result = await stageSources({ cwd, providers: ["devin", "github", "opencode"] });

    const root = stagingRoot(cwd);
    expect(result.promptPaths).toEqual([
      join(root, "devin", "prompts"),
      join(root, "github", "prompts"),
      join(root, "opencode", "prompts"),
    ]);
    expect(await listing(join(root, "github", "prompts"))).toEqual([
      "no-frontmatter.md",
      "review.md",
    ]);
    expect(await listing(join(root, "opencode", "prompts"))).toEqual(["explain.md"]);
    expect(await listing(join(root, "devin", "prompts"))).toEqual(["deploy.md"]);
  });

  it("drops .prompt from a GitHub prompt's name, so review.prompt.md is /review", async () => {
    const cwd = await sampleRepo();

    await stageSources({ cwd, providers: ["github"] });

    const names = await listing(join(stagingRoot(cwd), "github", "prompts"));
    expect(names).toContain("review.md");
    expect(names.some((name) => name.includes(".prompt"))).toBe(false);
  });

  it("tags the description and keeps the body and the other frontmatter as they were", async () => {
    const cwd = await sampleRepo();

    await stageSources({ cwd, providers: ["github"] });

    const staged = await readFile(join(stagingRoot(cwd), "github", "prompts", "review.md"), "utf8");
    const { frontmatter, body } = parseFrontmatter(staged);
    expect(frontmatter).toEqual({
      description: "[github] Review the selected code for bugs and missing tests.",
      mode: "agent",
      tools: ["codebase", "search"],
    });
    // biome-ignore lint/suspicious/noTemplateCurlyInString: this is Copilot's own variable syntax
    expect(body).toBe("Review ${input:target} for bugs and missing tests. Report bugs first.");
  });

  it("makes a tagged description from the first line when a prompt has no frontmatter", async () => {
    const cwd = await sampleRepo();

    await stageSources({ cwd, providers: ["github"] });

    const staged = await readFile(
      join(stagingRoot(cwd), "github", "prompts", "no-frontmatter.md"),
      "utf8",
    );
    const { frontmatter, body } = parseFrontmatter(staged);
    expect(frontmatter.description).toBe(
      "[github] Summarise the staged changes as a short commit message.",
    );
    expect(body).toContain("Keep it under 72 characters.");
  });

  it("tags OpenCode commands and Devin workflows", async () => {
    const cwd = await sampleRepo();

    await stageSources({ cwd, providers: ["opencode", "devin"] });

    const explain = await readFile(
      join(stagingRoot(cwd), "opencode", "prompts", "explain.md"),
      "utf8",
    );
    expect(parseFrontmatter(explain).frontmatter).toEqual({
      description: "[opencode] Explain how a piece of code works.",
      agent: "plan",
    });
    const deploy = await readFile(join(stagingRoot(cwd), "devin", "prompts", "deploy.md"), "utf8");
    expect(parseFrontmatter(deploy).frontmatter.description).toBe(
      "[devin] Deploy the service to staging.",
    );
  });

  it("ignores GitHub files that do not end in .prompt.md", async () => {
    const cwd = await sampleRepo();
    await writePrompt(cwd, ".github/prompts", "prompt.md", "Not a prompt file.\n");

    await stageSources({ cwd, providers: ["github"] });

    const names = await listing(join(stagingRoot(cwd), "github", "prompts"));
    expect(names).not.toContain("ignored.md");
    expect(names).not.toContain("prompt.md");
  });

  it("ignores nested OpenCode commands and the legacy command folder", async () => {
    const cwd = await sampleRepo();

    await stageSources({ cwd, providers: ["opencode"] });

    expect(await listing(join(stagingRoot(cwd), "opencode", "prompts"))).toEqual(["explain.md"]);
  });

  it("ignores hidden files and folders whose name ends like a prompt", async () => {
    const cwd = await makeTempDir();
    await writePrompt(cwd, ".devin/workflows", ".hidden.md", "Hidden.\n");
    await mkdir(join(cwd, ".devin", "workflows", "folder.md"), { recursive: true });
    await writePrompt(cwd, ".devin/workflows", "shown.md", "Shown.\n");

    await stageSources({ cwd, providers: ["devin"] });

    expect(await listing(join(stagingRoot(cwd), "devin", "prompts"))).toEqual(["shown.md"]);
  });

  it("keeps spaces and capital letters in the command name", async () => {
    const cwd = await makeTempDir();
    await writePrompt(cwd, ".github/prompts", "My Prompt.prompt.md", "Do it.\n");

    await stageSources({ cwd, providers: ["github"] });

    expect(await listing(join(stagingRoot(cwd), "github", "prompts"))).toEqual(["My Prompt.md"]);
  });

  it("skips a prompt with malformed YAML and keeps the others", async () => {
    const cwd = await sampleRepo();
    await writePrompt(
      cwd,
      ".devin/workflows",
      "broken.md",
      "---\ndescription: [never closed\n---\nBody\n",
    );

    const result = await stageSources({ cwd, providers: ["devin"] });

    expect(await listing(join(stagingRoot(cwd), "devin", "prompts"))).toEqual(["deploy.md"]);
    expect(result.warnings).toContainEqual(
      expect.stringMatching(/^Skipped \.devin\/workflows\/broken\.md: .*not valid YAML/),
    );
  });

  it("follows a prompt file that is a symbolic link", async () => {
    const cwd = await makeTempDir();
    const elsewhere = await makeTempDir();
    await writeFile(join(elsewhere, "shared.md"), "---\ndescription: Shared.\n---\nBody\n");
    await mkdir(join(cwd, ".devin", "workflows"), { recursive: true });
    await symlink(join(elsewhere, "shared.md"), join(cwd, ".devin", "workflows", "shared.md"));

    await stageSources({ cwd, providers: ["devin"] });

    const staged = await readFile(join(stagingRoot(cwd), "devin", "prompts", "shared.md"), "utf8");
    expect(parseFrontmatter(staged).frontmatter.description).toBe("[devin] Shared.");
  });

  it("never changes the repository's own prompt files", async () => {
    const cwd = await sampleRepo();
    const path = join(cwd, ".github", "prompts", "review.prompt.md");
    const original = await readFile(path, "utf8");

    await stageSources({ cwd, providers: ["github"] });

    expect(await readFile(path, "utf8")).toBe(original);
    expect(await listing(join(cwd, ".github", "prompts"))).toEqual([
      "ignored.md",
      "no-frontmatter.prompt.md",
      "review.prompt.md",
    ]);
  });

  it("stages prompts for a provider that has no skills, and the other way round", async () => {
    const cwd = await makeTempDir();
    await writePrompt(cwd, ".github/prompts", "only.prompt.md", "Only a prompt.\n");
    await writeSkill(
      cwd,
      ".opencode/skills",
      "only",
      "---\ndescription: Only a skill.\n---\nBody\n",
    );

    const result = await stageSources({ cwd, providers: ["github", "opencode"] });

    const root = stagingRoot(cwd);
    expect(result.skillPaths).toEqual([join(root, "opencode", "skills")]);
    expect(result.promptPaths).toEqual([join(root, "github", "prompts")]);
    expect(await listing(join(root, "github"))).toEqual(["prompts"]);
    expect(await listing(join(root, "opencode"))).toEqual(["skills"]);
  });

  it("removes a staged prompt when it is deleted from the repository", async () => {
    const cwd = await sampleRepo();
    await stageSources({ cwd, providers: ["github"] });
    await rm(join(cwd, ".github", "prompts", "review.prompt.md"));

    await stageSources({ cwd, providers: ["github"] });

    expect(await listing(join(stagingRoot(cwd), "github", "prompts"))).toEqual([
      "no-frontmatter.md",
    ]);
  });

  it("removes the staged prompts folder when the last prompt is deleted", async () => {
    const cwd = await makeTempDir();
    await writePrompt(cwd, ".devin/workflows", "one.md", "One.\n");
    await writeSkill(cwd, ".devin/skills", "kept", "---\ndescription: Kept.\n---\nBody\n");
    await stageSources({ cwd, providers: ["devin"] });
    await rm(join(cwd, ".devin", "workflows", "one.md"));

    await stageSources({ cwd, providers: ["devin"] });

    expect(await listing(join(stagingRoot(cwd), "devin"))).toEqual(["skills"]);
  });

  it.skipIf(isRoot)(
    "warns and keeps the earlier staged copy when a prompt cannot be read",
    async () => {
      const cwd = await makeTempDir();
      await writePrompt(cwd, ".devin/workflows", "fragile.md", "Original.\n");
      await writePrompt(cwd, ".devin/workflows", "fine.md", "Fine.\n");
      await stageSources({ cwd, providers: ["devin"] });
      await chmod(join(cwd, ".devin", "workflows", "fragile.md"), 0o000);

      const result = await stageSources({ cwd, providers: ["devin"] });

      expect(result.warnings).toEqual([
        expect.stringContaining("Skipped .devin/workflows/fragile.md"),
      ]);
      expect(await listing(join(stagingRoot(cwd), "devin", "prompts"))).toEqual([
        "fine.md",
        "fragile.md",
      ]);
    },
  );
});

describe("stageSources: name clashes", () => {
  it("keeps the first provider's skill and warns, naming both files in the repository", async () => {
    const cwd = await sampleRepo();

    const result = await stageSources({ cwd, providers: ["github", "opencode"] });

    const root = stagingRoot(cwd);
    expect(await listing(join(root, "opencode", "skills"))).toEqual(["explain-code"]);
    const staged = await readFile(
      join(root, "github", "skills", "code-review", "SKILL.md"),
      "utf8",
    );
    expect(parseFrontmatter(staged).frontmatter.description).toMatch(/^\[github\] Review a change/);
    expect(result.warnings).toContainEqual(
      'Skipped .opencode/skills/code-review/SKILL.md (opencode): a skill named "code-review" is already provided by .github/skills/code-review/SKILL.md, which comes first in your providers list',
    );
  });

  it("lets the order of the providers list decide the winner", async () => {
    const cwd = await sampleRepo();

    const result = await stageSources({ cwd, providers: ["opencode", "github"] });

    const root = stagingRoot(cwd);
    const staged = await readFile(
      join(root, "opencode", "skills", "code-review", "SKILL.md"),
      "utf8",
    );
    expect(parseFrontmatter(staged).frontmatter.description).toMatch(/^\[opencode\] A second/);
    expect(await listing(join(root, "github", "skills"))).not.toContain("code-review");
    expect(result.warnings).toContainEqual(
      expect.stringContaining("Skipped .github/skills/code-review/SKILL.md (github)"),
    );
  });

  it("warns once per clash and never when there is none", async () => {
    const cwd = await sampleRepo();

    const clashing = await stageSources({ cwd, providers: ["github", "opencode"] });
    const separate = await stageSources({ cwd, providers: ["github", "devin"] });

    expect(
      clashing.warnings.filter((warning) => warning.includes("already provided")),
    ).toHaveLength(1);
    expect(separate.warnings.filter((warning) => warning.includes("already provided"))).toEqual([]);
  });

  it("compares the name declared in the frontmatter, not the folder name", async () => {
    const cwd = await makeTempDir();
    await writeSkill(
      cwd,
      ".github/skills",
      "one",
      "---\nname: shared\ndescription: First.\n---\nA\n",
    );
    await writeSkill(
      cwd,
      ".opencode/skills",
      "two",
      "---\nname: shared\ndescription: Second.\n---\nB\n",
    );

    const result = await stageSources({ cwd, providers: ["github", "opencode"] });

    expect(result.skillPaths).toEqual([join(stagingRoot(cwd), "github", "skills")]);
    expect(result.warnings).toEqual([expect.stringContaining('a skill named "shared"')]);
  });

  it("lets a later provider win when the first one's skill was skipped", async () => {
    const cwd = await makeTempDir();
    await writeSkill(cwd, ".github/skills", "dup", "---\nname: dup\n---\nNo description.\n");
    await writeSkill(
      cwd,
      ".opencode/skills",
      "dup",
      "---\nname: dup\ndescription: Works.\n---\nB\n",
    );

    const result = await stageSources({ cwd, providers: ["github", "opencode"] });

    expect(result.skillPaths).toEqual([join(stagingRoot(cwd), "opencode", "skills")]);
    expect(result.warnings).toEqual([expect.stringContaining("it has no description")]);
  });

  it("keeps the first prompt and warns when two providers define the same command", async () => {
    const cwd = await sampleRepo();
    await writePrompt(
      cwd,
      ".devin/workflows",
      "review.md",
      "---\ndescription: Devin review.\n---\nB\n",
    );

    const result = await stageSources({ cwd, providers: ["github", "devin"] });

    const root = stagingRoot(cwd);
    expect(await listing(join(root, "devin", "prompts"))).toEqual(["deploy.md"]);
    expect(result.warnings).toContainEqual(
      'Skipped .devin/workflows/review.md (devin): a prompt named "/review" is already provided by .github/prompts/review.prompt.md, which comes first in your providers list',
    );
  });

  it("does not treat a skill and a prompt with the same name as a clash", async () => {
    const cwd = await makeTempDir();
    await writeSkill(cwd, ".github/skills", "review", "---\ndescription: A skill.\n---\nA\n");
    await writePrompt(cwd, ".github/prompts", "review.prompt.md", "A prompt.\n");

    const result = await stageSources({ cwd, providers: ["github"] });

    expect(result.warnings).toEqual([]);
    expect(result.skillPaths).toHaveLength(1);
    expect(result.promptPaths).toHaveLength(1);
  });
});

describe("stageSources: the staging folder", () => {
  it("reports a staging folder that cannot be created", async () => {
    const cwd = await makeTempDir();
    await writeSkill(cwd, ".github/skills", "demo", "---\ndescription: Demo.\n---\nBody\n");
    // A file where the Pi config folder should be makes it impossible to create the staging folder.
    await writeFile(join(cwd, CONFIG_DIR_NAME), "not a folder");

    await expect(stageSources({ cwd, providers: ["github"] })).rejects.toBeInstanceOf(
      StagingFolderError,
    );
  });

  it("keeps the earlier staged copy of a skill that cannot be read this time", async () => {
    const cwd = await makeTempDir();
    await writeSkill(cwd, ".github/skills", "steady", "---\ndescription: Steady.\n---\nBody\n");
    await stageSources({ cwd, providers: ["github"] });
    await rm(join(cwd, ".github", "skills", "steady", "SKILL.md"));
    await mkdir(join(cwd, ".github", "skills", "steady", "SKILL.md"));

    const result = await stageSources({ cwd, providers: ["github"] });

    expect(result.warnings).toHaveLength(1);
    expect(await listing(join(stagingRoot(cwd), "github", "skills"))).toEqual(["steady"]);
  });

  it("ignores itself so it never needs a .gitignore entry", async () => {
    const cwd = await sampleRepo();

    await stageSources({ cwd, providers: ["github"] });

    expect(await readFile(join(stagingRoot(cwd), ".gitignore"), "utf8")).toBe("*\n");
  });

  it("gives the same result when run again", async () => {
    const cwd = await sampleRepo();
    const first = await stageSources({ cwd, providers: ["github", "opencode"] });
    const before = await readFile(
      join(stagingRoot(cwd), "github", "skills", "code-review", "SKILL.md"),
      "utf8",
    );

    const second = await stageSources({ cwd, providers: ["github", "opencode"] });

    expect(second).toEqual(first);
    expect(
      await readFile(join(stagingRoot(cwd), "github", "skills", "code-review", "SKILL.md"), "utf8"),
    ).toBe(before);
  });

  it("picks up an edited skill on the next run", async () => {
    const cwd = await sampleRepo();
    await stageSources({ cwd, providers: ["github"] });
    await writeSkill(
      cwd,
      ".github/skills",
      "code-review",
      "---\ndescription: Changed.\n---\nNew\n",
    );

    await stageSources({ cwd, providers: ["github"] });

    const staged = await readFile(
      join(stagingRoot(cwd), "github", "skills", "code-review", "SKILL.md"),
      "utf8",
    );
    expect(parseFrontmatter(staged).frontmatter.description).toBe("[github] Changed.");
  });

  it("removes a skill that was deleted from the repository", async () => {
    const cwd = await sampleRepo();
    await stageSources({ cwd, providers: ["github"] });
    await rm(join(cwd, ".github", "skills", "multiline-desc"), { recursive: true });

    await stageSources({ cwd, providers: ["github"] });

    expect(await listing(join(stagingRoot(cwd), "github", "skills"))).toEqual([
      "already-tagged",
      "code-review",
    ]);
  });

  it("removes a link to a file that was deleted from a skill folder", async () => {
    const cwd = await sampleRepo();
    await stageSources({ cwd, providers: ["github"] });
    await rm(join(cwd, ".github", "skills", "code-review", "scripts"), { recursive: true });

    await stageSources({ cwd, providers: ["github"] });

    expect(await listing(join(stagingRoot(cwd), "github", "skills", "code-review"))).toEqual([
      "SKILL.md",
      "references",
    ]);
  });

  it("removes a provider's staged files when it is switched off", async () => {
    const cwd = await sampleRepo();
    await stageSources({ cwd, providers: ["github", "opencode"] });

    await stageSources({ cwd, providers: ["github"] });

    expect(await listing(stagingRoot(cwd))).toEqual([".gitignore", "github"]);
  });

  it("cleans up everything when every provider is switched off", async () => {
    const cwd = await sampleRepo();
    await stageSources({ cwd, providers: ["github"] });

    await stageSources({ cwd, providers: [] });

    expect(await listing(stagingRoot(cwd))).toEqual([".gitignore"]);
  });

  it("deleting staged files never deletes the repository's files", async () => {
    const cwd = await sampleRepo();
    await stageSources({ cwd, providers: ["github"] });

    await stageSources({ cwd, providers: [] });

    expect(
      await readFile(join(cwd, ".github", "skills", "code-review", "scripts", "lint.sh"), "utf8"),
    ).toContain("linting");
  });

  it("stays correct when several runs happen at the same time", async () => {
    const cwd = await sampleRepo();

    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        stageSources({ cwd, providers: ["github", "opencode", "devin"] }),
      ),
    );

    for (const result of results) {
      expect(result.skillPaths).toHaveLength(3);
    }
    expect(await listing(join(stagingRoot(cwd), "github", "skills"))).toEqual([
      "already-tagged",
      "code-review",
      "multiline-desc",
    ]);
  });
});

describe("stageSources: what Pi sees", () => {
  it("loads every staged skill with its tagged description and no problems", async () => {
    const cwd = await sampleRepo();

    const { skillPaths } = await stageSources({ cwd, providers: ["github", "opencode", "devin"] });

    const loaded = skillPaths.map((dir) => loadSkillsFromDir({ dir, source: "test" }));
    expect(loaded.flatMap((result) => result.diagnostics)).toEqual([]);
    const descriptions = Object.fromEntries(
      loaded.flatMap((result) => result.skills).map((skill) => [skill.filePath, skill.description]),
    );
    const root = stagingRoot(cwd);
    expect(descriptions[join(root, "github", "skills", "code-review", "SKILL.md")]).toMatch(
      /^\[github\] /,
    );
    expect(descriptions[join(root, "opencode", "skills", "explain-code", "SKILL.md")]).toMatch(
      /^\[opencode\] /,
    );
    expect(descriptions[join(root, "devin", "skills", "release", "SKILL.md")]).toMatch(
      /^\[devin\] /,
    );
    // Six skills have a description, but github and opencode both define `code-review`.
    expect(Object.keys(descriptions)).toHaveLength(5);
  });
});
