import { cp, mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { projectConfigPath } from "../../lib/config/index.ts";
import { fixturePath, useTempDirs } from "../../test/support/fixtures.ts";
import { hasSkippedContent, untrustedMessage } from "./trust.ts";

const { makeTempDir } = useTempDirs();

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("hasSkippedContent", () => {
  it("is false for a folder with nothing this extension would load", async () => {
    const cwd = await makeTempDir();

    expect(await hasSkippedContent(cwd, ["github", "opencode", "devin"])).toBe(false);
  });

  it("is true when the project has its own config file", async () => {
    const cwd = await makeTempDir();
    const target = projectConfigPath(cwd);
    await mkdir(dirname(target), { recursive: true });
    await cp(fixturePath("agent-sources", "configs", "project-valid.json"), target);

    expect(await hasSkippedContent(cwd, [])).toBe(true);
  });

  it("is true when an enabled provider has a skills folder", async () => {
    const cwd = await makeTempDir();
    await mkdir(join(cwd, ".github", "skills"), { recursive: true });

    expect(await hasSkippedContent(cwd, ["github"])).toBe(true);
  });

  it("is true when an enabled provider has a prompts folder", async () => {
    const cwd = await makeTempDir();
    await mkdir(join(cwd, ".devin", "workflows"), { recursive: true });

    expect(await hasSkippedContent(cwd, ["devin"])).toBe(true);
  });

  it("ignores folders that belong to providers the user did not enable", async () => {
    const cwd = await makeTempDir();
    await mkdir(join(cwd, ".opencode", "skills"), { recursive: true });

    expect(await hasSkippedContent(cwd, ["github"])).toBe(false);
  });

  it("ignores a plain file where a folder is expected", async () => {
    const cwd = await makeTempDir();
    await mkdir(join(cwd, ".github"), { recursive: true });
    await writeFile(join(cwd, ".github", "skills"), "not a folder");

    expect(await hasSkippedContent(cwd, ["github"])).toBe(false);
  });
});

describe("untrustedMessage", () => {
  it("tells the user how to allow the project", async () => {
    vi.stubEnv("PI_CODING_AGENT_DIR", await makeTempDir());

    const message = untrustedMessage();

    expect(message).toContain("/trust");
    expect(message).toContain("agentSources.skipTrust");
    expect(message).toContain("pi-utensils.json");
  });
});
