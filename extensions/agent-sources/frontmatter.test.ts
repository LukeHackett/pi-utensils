import { parseFrontmatter } from "@earendil-works/pi-coding-agent";
import { describe, expect, it } from "vitest";
import {
  MAX_DESCRIPTION_LENGTH,
  tagDescription,
  tagPromptFile,
  tagSkillFile,
} from "./frontmatter.ts";

function descriptionOf(content: string): unknown {
  return parseFrontmatter(content).frontmatter.description;
}

describe("tagDescription", () => {
  it("puts the provider in square brackets in front", () => {
    expect(tagDescription("Review code.", "github")).toBe("[github] Review code.");
  });

  it("does not tag a description twice", () => {
    expect(tagDescription("[github] Review code.", "github")).toBe("[github] Review code.");
  });

  it("tags a description that carries a different provider's tag", () => {
    expect(tagDescription("[devin] Review code.", "github")).toBe("[github] [devin] Review code.");
  });

  it("returns just the tag for an empty description", () => {
    expect(tagDescription("", "github")).toBe("[github]");
  });

  it("keeps a description that is exactly at the limit", () => {
    const description = "x".repeat(MAX_DESCRIPTION_LENGTH - "[github] ".length);

    const tagged = tagDescription(description, "github");

    expect(tagged).toHaveLength(MAX_DESCRIPTION_LENGTH);
    expect(tagged.endsWith("…")).toBe(false);
  });

  it("shortens a description that would pass the limit, ending with an ellipsis", () => {
    const tagged = tagDescription("x".repeat(5000), "github");

    expect(tagged).toHaveLength(MAX_DESCRIPTION_LENGTH);
    expect(tagged.startsWith("[github] x")).toBe(true);
    expect(tagged.endsWith("…")).toBe(true);
  });

  it("does not cut an emoji in half when shortening", () => {
    const tagged = tagDescription("😀".repeat(2000), "github");

    expect(tagged.length).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
    expect(tagged).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/);
    expect(tagged.endsWith("…")).toBe(true);
  });
});

describe("tagSkillFile", () => {
  it("tags the description and keeps the other frontmatter and the body", () => {
    const result = tagSkillFile(
      "---\nname: demo\ndescription: Do the demo.\nlicense: MIT\n---\n\n# Demo\n\nBody text.\n",
      "github",
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const parsed = parseFrontmatter(result.content);
    expect(parsed.frontmatter).toEqual({
      name: "demo",
      description: "[github] Do the demo.",
      license: "MIT",
    });
    expect(parsed.body).toBe("# Demo\n\nBody text.");
    expect(result.description).toBe("[github] Do the demo.");
    expect(result.name).toBe("demo");
  });

  it("keeps the description where it was in the frontmatter", () => {
    const result = tagSkillFile("---\ndescription: First.\nname: demo\n---\nBody\n", "github");

    expect(result.ok && result.content.indexOf("description")).toBeLessThan(
      result.ok ? result.content.indexOf("name:") : 0,
    );
  });

  it("flattens a multi-line description into one tagged line", () => {
    const result = tagSkillFile(
      "---\nname: demo\ndescription: >\n  First line.\n  Second line.\n---\nBody\n",
      "opencode",
    );

    expect(result.ok && result.description).toBe("[opencode] First line. Second line.");
  });

  it("keeps nested values such as lists", () => {
    const result = tagSkillFile(
      "---\nname: demo\ndescription: Demo.\nallowed-tools:\n  - read\n  - grep\n---\nBody\n",
      "devin",
    );

    expect(result.ok && parseFrontmatter(result.content).frontmatter["allowed-tools"]).toEqual([
      "read",
      "grep",
    ]);
  });

  it("is idempotent when run on its own output", () => {
    const first = tagSkillFile("---\nname: demo\ndescription: Demo.\n---\nBody\n", "github");
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const second = tagSkillFile(first.content, "github");

    expect(second.ok && second.content).toBe(first.content);
  });

  it("handles Windows line endings", () => {
    const result = tagSkillFile(
      "---\r\nname: demo\r\ndescription: Demo.\r\n---\r\nBody\r\n",
      "github",
    );

    expect(result.ok && result.description).toBe("[github] Demo.");
  });

  it("handles a leading byte order mark", () => {
    const result = tagSkillFile("\uFEFF---\nname: demo\ndescription: Demo.\n---\nBody\n", "github");

    expect(result.ok && result.description).toBe("[github] Demo.");
  });

  it("returns no name when the frontmatter declares none", () => {
    const result = tagSkillFile("---\ndescription: Demo.\n---\nBody\n", "github");

    expect(result.ok && result.name).toBeUndefined();
  });

  it.each([
    ["no frontmatter", "# Just a heading\n"],
    ["no description", "---\nname: demo\n---\nBody\n"],
    ["an empty description", "---\nname: demo\ndescription: '  '\n---\nBody\n"],
    ["a description that is not text", "---\nname: demo\ndescription: 42\n---\nBody\n"],
  ])("rejects a skill with %s", (_label, content) => {
    expect(tagSkillFile(content, "github")).toEqual({ ok: false, reason: "it has no description" });
  });

  it("rejects frontmatter that is not valid YAML", () => {
    const result = tagSkillFile("---\ndescription: [never closed\n---\nBody\n", "github");

    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toContain("not valid YAML");
  });

  it("rejects frontmatter that is a list instead of key/value pairs", () => {
    const result = tagSkillFile("---\n- one\n- two\n---\nBody\n", "github");

    expect(result).toEqual({
      ok: false,
      reason: "its frontmatter is not a set of key/value pairs",
    });
  });

  it("shortens a description that would pass Pi's limit", () => {
    const result = tagSkillFile(`---\ndescription: ${"y".repeat(2000)}\n---\nBody\n`, "github");

    expect(result.ok && result.description.length).toBe(MAX_DESCRIPTION_LENGTH);
    expect(result.ok && descriptionOf(result.content)).toBe(result.ok && result.description);
  });
});

describe("tagPromptFile", () => {
  it("tags a declared description and keeps the other frontmatter", () => {
    const result = tagPromptFile(
      "---\ndescription: Review the code.\nmode: agent\ntools: [search]\n---\nReview $ARGUMENTS\n",
      "github",
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const parsed = parseFrontmatter(result.content);
    expect(parsed.frontmatter).toEqual({
      description: "[github] Review the code.",
      mode: "agent",
      tools: ["search"],
    });
    expect(parsed.body).toBe("Review $ARGUMENTS");
  });

  it("makes a description from the first non-empty line when there is no frontmatter", () => {
    const result = tagPromptFile("\n\nExplain this code clearly.\nMore detail.\n", "opencode");

    expect(result.ok && result.description).toBe("[opencode] Explain this code clearly.");
    expect(result.ok && parseFrontmatter(result.content).body).toContain("More detail.");
  });

  it("shortens a long first line the way Pi does", () => {
    const result = tagPromptFile(`${"a".repeat(100)}\n`, "devin");

    expect(result.ok && result.description).toBe(`[devin] ${"a".repeat(60)}...`);
  });

  it("uses the first line when the description is not text", () => {
    const result = tagPromptFile("---\ndescription: 7\n---\nDo the thing.\n", "devin");

    expect(result.ok && result.description).toBe("[devin] Do the thing.");
  });

  it("returns just the tag for an empty prompt", () => {
    const result = tagPromptFile("", "github");

    expect(result.ok && result.description).toBe("[github]");
  });

  it("rejects frontmatter that is not valid YAML", () => {
    const result = tagPromptFile("---\ndescription: [never closed\n---\nBody\n", "github");

    expect(result.ok).toBe(false);
  });
});
