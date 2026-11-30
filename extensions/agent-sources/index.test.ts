import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  CONFIG_DIR_NAME,
  type ExtensionAPI,
  type ExtensionContext,
  type ResourcesDiscoverEvent,
  type ResourcesDiscoverResult,
} from "@earendil-works/pi-coding-agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectConfigPath, userConfigPath } from "../../lib/config/index.ts";
import { fixturePath, useTempDirs } from "../../test/support/fixtures.ts";
import agentSources from "./index.ts";

const { makeTempDir, copyFixture } = useTempDirs();

type Handler = (
  event: ResourcesDiscoverEvent,
  ctx: ExtensionContext,
) => Promise<ResourcesDiscoverResult>;

function registerHandler(): Handler {
  const on = vi.fn();
  agentSources({ on } as unknown as ExtensionAPI);
  expect(on).toHaveBeenCalledWith("resources_discover", expect.any(Function));
  return on.mock.calls[0]?.[1] as Handler;
}

function fakeContext(overrides: Partial<ExtensionContext> = {}) {
  const notify = vi.fn();
  const ctx = {
    hasUI: true,
    ui: { notify },
    isProjectTrusted: () => true,
    ...overrides,
  } as unknown as ExtensionContext;
  return { ctx, notify };
}

const discoverEvent = (cwd: string): ResourcesDiscoverEvent => ({
  type: "resources_discover",
  cwd,
  reason: "startup",
});

beforeEach(async () => {
  // Keep the developer's real ~/.pi/agent/pi-utensils.json out of every test.
  vi.stubEnv("PI_CODING_AGENT_DIR", await makeTempDir());
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("agent-sources extension", () => {
  it("returns no resources and no warnings when nothing is configured", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext();

    const result = await handler(discoverEvent(await makeTempDir()), ctx);

    expect(result).toEqual({ skillPaths: [], promptPaths: [] });
    expect(notify).not.toHaveBeenCalled();
  });

  it("surfaces problems found in the project config", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext();
    const cwd = await makeTempDir();
    const target = projectConfigPath(cwd);
    await mkdir(dirname(target), { recursive: true });
    await cp(fixturePath("agent-sources", "configs", "unknown-provider.json"), target);

    await handler(discoverEvent(cwd), ctx);

    expect(notify).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('unknown provider "windsurf"'),
      "warning",
    );
  });
});

async function writeUserConfig(fixtureName: string): Promise<void> {
  await cp(fixturePath("agent-sources", "configs", fixtureName), userConfigPath());
}

async function writeProjectConfig(cwd: string, fixtureName: string): Promise<void> {
  const target = projectConfigPath(cwd);
  await mkdir(dirname(target), { recursive: true });
  await cp(fixturePath("agent-sources", "configs", fixtureName), target);
}

describe("skills", () => {
  it("returns the staged skill folders for the providers in the project config", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext();
    const cwd = await copyFixture("agent-sources", "sample-repo");
    const root = join(cwd, CONFIG_DIR_NAME, ".cache", "pi-utensils");

    const result = await handler(discoverEvent(cwd), ctx);

    expect(result.skillPaths).toEqual([
      join(root, "github", "skills"),
      join(root, "opencode", "skills"),
      join(root, "devin", "skills"),
    ]);
    expect(result.promptPaths).toEqual([
      join(root, "github", "prompts"),
      join(root, "opencode", "prompts"),
      join(root, "devin", "prompts"),
    ]);
    // The fixture has one skill with no description and one with broken YAML.
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("no-description"),
      "warning",
    );
    expect(notify.mock.calls[0]?.[0]).toContain("bad-yaml");
  });

  it("loads nothing for a provider that is not enabled", async () => {
    const handler = registerHandler();
    const { ctx } = fakeContext();
    const cwd = await copyFixture("agent-sources", "sample-repo");
    await writeFile(
      projectConfigPath(cwd),
      JSON.stringify({ version: 1, agentSources: { providers: ["opencode"] } }),
    );

    const result = await handler(discoverEvent(cwd), ctx);

    expect(result.skillPaths).toEqual([
      join(cwd, CONFIG_DIR_NAME, ".cache", "pi-utensils", "opencode", "skills"),
    ]);
  });

  it("uses the providers from the user config when the project sets none", async () => {
    const handler = registerHandler();
    const { ctx } = fakeContext();
    const cwd = await copyFixture("agent-sources", "sample-repo");
    await rm(projectConfigPath(cwd));
    await writeUserConfig("user-valid.json");

    const result = await handler(discoverEvent(cwd), ctx);

    expect(result.skillPaths).toHaveLength(2);
  });

  it("loads nothing when no config enables a provider", async () => {
    const handler = registerHandler();
    const { ctx } = fakeContext();
    const cwd = await copyFixture("agent-sources", "sample-repo");
    await rm(projectConfigPath(cwd));

    const result = await handler(discoverEvent(cwd), ctx);

    expect(result.skillPaths).toEqual([]);
  });

  it("loads nothing from an untrusted project, even with providers enabled", async () => {
    const handler = registerHandler();
    const { ctx } = fakeContext({ isProjectTrusted: () => false });
    const cwd = await copyFixture("agent-sources", "sample-repo");

    const result = await handler(discoverEvent(cwd), ctx);

    expect(result.skillPaths).toEqual([]);
  });

  it("loads an untrusted project's skills when the user config sets skipTrust", async () => {
    const handler = registerHandler();
    const { ctx } = fakeContext({ isProjectTrusted: () => false });
    const cwd = await copyFixture("agent-sources", "sample-repo");
    await writeUserConfig("user-skiptrust.json");

    const result = await handler(discoverEvent(cwd), ctx);

    expect(result.skillPaths).toHaveLength(3);
  });

  it("gives one warning, not one per skill, when the staging folder cannot be created", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext();
    const cwd = await makeTempDir();
    await mkdir(join(cwd, ".github", "skills", "one"), { recursive: true });
    await writeFile(
      join(cwd, ".github", "skills", "one", "SKILL.md"),
      "---\ndescription: One.\n---\nBody\n",
    );
    await mkdir(join(cwd, ".github", "skills", "two"), { recursive: true });
    await writeFile(
      join(cwd, ".github", "skills", "two", "SKILL.md"),
      "---\ndescription: Two.\n---\nBody\n",
    );
    // A file where the Pi config folder should be makes the staging folder impossible to create.
    await writeFile(join(cwd, CONFIG_DIR_NAME), "not a folder");
    await writeUserConfig("user-valid.json");

    const result = await handler(discoverEvent(cwd), ctx);

    expect(result).toEqual({ skillPaths: [], promptPaths: [] });
    expect(notify).toHaveBeenCalledOnce();
    const message = String(notify.mock.calls[0]?.[0]);
    expect(message.match(/^- /gm)).toHaveLength(1);
    expect(message).toContain("Could not write to");
  });

  it("uses the directory Pi reports, not the process's working directory", async () => {
    const handler = registerHandler();
    const { ctx } = fakeContext();
    const cwd = await copyFixture("agent-sources", "sample-repo");

    const result = await handler(discoverEvent(cwd), ctx);

    expect(result.skillPaths?.every((path) => path.startsWith(cwd))).toBe(true);
  });
});

describe("trust gate", () => {
  const untrusted = { isProjectTrusted: () => false };

  it("reads the project config when the project is trusted", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext();
    const cwd = await makeTempDir();
    await writeProjectConfig(cwd, "unknown-provider.json");

    await handler(discoverEvent(cwd), ctx);

    expect(notify).toHaveBeenCalledWith(expect.stringContaining("windsurf"), "warning");
  });

  it("does not read the project config when the project is untrusted", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext(untrusted);
    const cwd = await makeTempDir();
    await writeProjectConfig(cwd, "unknown-provider.json");

    const result = await handler(discoverEvent(cwd), ctx);

    expect(result).toEqual({ skillPaths: [], promptPaths: [] });
    expect(notify).toHaveBeenCalledOnce();
    expect(notify.mock.calls[0]?.[0]).toContain("not trusted");
    expect(notify.mock.calls[0]?.[0]).not.toContain("windsurf");
  });

  it("explains how to trust the project when an enabled provider has a folder", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext(untrusted);
    const cwd = await makeTempDir();
    await writeUserConfig("user-valid.json");
    await mkdir(join(cwd, ".github", "skills"), { recursive: true });

    await handler(discoverEvent(cwd), ctx);

    expect(notify).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("/trust"), "warning");
  });

  it("stays quiet when untrusted and the folder has nothing to load", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext(untrusted);
    await writeUserConfig("user-valid.json");

    const result = await handler(discoverEvent(await makeTempDir()), ctx);

    expect(result).toEqual({ skillPaths: [], promptPaths: [] });
    expect(notify).not.toHaveBeenCalled();
  });

  it("still reports problems in the user config when untrusted", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext(untrusted);
    await writeUserConfig("unknown-provider.json");

    await handler(discoverEvent(await makeTempDir()), ctx);

    expect(notify).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("windsurf"), "warning");
  });

  it("goes ahead on an untrusted project when the user config sets skipTrust", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext(untrusted);
    const cwd = await makeTempDir();
    await writeUserConfig("user-skiptrust.json");
    await writeProjectConfig(cwd, "unknown-provider.json");

    await handler(discoverEvent(cwd), ctx);

    expect(notify).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("windsurf"), "warning");
  });

  it("does not let a project config's skipTrust bypass the gate", async () => {
    const handler = registerHandler();
    const { ctx, notify } = fakeContext(untrusted);
    const cwd = await makeTempDir();
    await writeProjectConfig(cwd, "project-skiptrust.json");

    await handler(discoverEvent(cwd), ctx);

    expect(notify).toHaveBeenCalledOnce();
    expect(notify.mock.calls[0]?.[0]).toContain("not trusted");
    expect(notify.mock.calls[0]?.[0]).not.toContain("only applies in your user config");
  });

  it("writes the notice to stderr when there is no UI", async () => {
    const handler = registerHandler();
    const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    const { ctx, notify } = fakeContext({ ...untrusted, hasUI: false });
    const cwd = await makeTempDir();
    await writeProjectConfig(cwd, "project-valid.json");

    await handler(discoverEvent(cwd), ctx);

    expect(notify).not.toHaveBeenCalled();
    expect(write).toHaveBeenCalledWith(expect.stringContaining("not trusted"));
    write.mockRestore();
  });
});
