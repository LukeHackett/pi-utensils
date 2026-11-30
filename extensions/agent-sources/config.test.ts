import { cp, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { projectConfigPath, userConfigPath } from "../../lib/config/index.ts";
import { fixturePath, useTempDirs } from "../../test/support/fixtures.ts";
import { CONFIG_KEY, loadProjectLayer, loadUserLayer, mergeLayers, parseLayer } from "./config.ts";

const { makeTempDir } = useTempDirs();

afterEach(() => {
  vi.unstubAllEnvs();
});

async function installUserConfig(fixtureName: string | undefined): Promise<void> {
  const agentDir = await makeTempDir();
  vi.stubEnv("PI_CODING_AGENT_DIR", agentDir);
  if (fixtureName) {
    await cp(fixturePath("agent-sources", "configs", fixtureName), userConfigPath());
  }
}

async function projectWithConfig(fixtureName: string | undefined): Promise<string> {
  const cwd = await makeTempDir();
  if (fixtureName) {
    const target = projectConfigPath(cwd);
    await mkdir(dirname(target), { recursive: true });
    await cp(fixturePath("agent-sources", "configs", fixtureName), target);
  }
  return cwd;
}

describe("parseLayer", () => {
  it("returns an empty layer when the key is absent", () => {
    expect(parseLayer(undefined, "user", "u.json")).toEqual({ layer: {}, warnings: [] });
  });

  it.each([["text"], [1], [[]], [null]])("ignores a section that is %j", (raw) => {
    const { layer, warnings } = parseLayer(raw, "user", "u.json");

    expect(layer).toEqual({});
    expect(warnings).toEqual([expect.stringContaining("expected an object")]);
  });

  it("keeps providers in the order they are listed", () => {
    const { layer, warnings } = parseLayer(
      { providers: ["devin", "github", "opencode"] },
      "project",
      "p.json",
    );

    expect(layer.providers).toEqual(["devin", "github", "opencode"]);
    expect(warnings).toEqual([]);
  });

  it("keeps an empty provider list, so a project can switch everything off", () => {
    expect(parseLayer({ providers: [] }, "project", "p.json").layer.providers).toEqual([]);
  });

  it("drops unknown providers with a warning that lists the known ones", () => {
    const { layer, warnings } = parseLayer({ providers: ["github", "windsurf"] }, "user", "u.json");

    expect(layer.providers).toEqual(["github"]);
    expect(warnings).toEqual([expect.stringContaining('unknown provider "windsurf"')]);
    expect(warnings[0]).toContain("github, opencode, devin");
  });

  it("drops duplicate providers, keeping the first", () => {
    const { layer, warnings } = parseLayer(
      { providers: ["devin", "github", "devin"] },
      "user",
      "u.json",
    );

    expect(layer.providers).toEqual(["devin", "github"]);
    expect(warnings).toEqual([expect.stringContaining('duplicate provider "devin"')]);
  });

  it("drops entries that are not text", () => {
    const { layer, warnings } = parseLayer({ providers: ["github", 3, null] }, "user", "u.json");

    expect(layer.providers).toEqual(["github"]);
    expect(warnings).toHaveLength(2);
  });

  it("ignores a providers value that is not a list", () => {
    const { layer, warnings } = parseLayer({ providers: "github" }, "user", "u.json");

    expect(layer.providers).toBeUndefined();
    expect(warnings).toEqual([expect.stringContaining("expected a list of provider ids")]);
  });

  it("does not treat names inherited from Object as providers", () => {
    const { layer } = parseLayer({ providers: ["toString", "__proto__"] }, "user", "u.json");

    expect(layer.providers).toEqual([]);
  });

  it("accepts skipTrust in the user layer", () => {
    expect(parseLayer({ skipTrust: true }, "user", "u.json").layer.skipTrust).toBe(true);
    expect(parseLayer({ skipTrust: false }, "user", "u.json").layer.skipTrust).toBe(false);
  });

  it("ignores a skipTrust value that is not true or false", () => {
    const { layer, warnings } = parseLayer({ skipTrust: "yes" }, "user", "u.json");

    expect(layer.skipTrust).toBeUndefined();
    expect(warnings).toEqual([expect.stringContaining("expected true or false")]);
  });

  it.each([[true], [false], ["yes"]])("ignores skipTrust %j in the project layer", (value) => {
    const { layer, warnings } = parseLayer({ skipTrust: value }, "project", "p.json");

    expect(layer.skipTrust).toBeUndefined();
    expect(warnings).toEqual([expect.stringContaining("only applies in your user config")]);
  });
});

describe("mergeLayers", () => {
  it("defaults to no providers and trust required", () => {
    expect(mergeLayers({}, {})).toEqual({ providers: [], skipTrust: false });
  });

  it("uses the user's providers when the project sets none", () => {
    expect(mergeLayers({ providers: ["github"] }, {}).providers).toEqual(["github"]);
  });

  it("lets the project's providers replace the user's instead of merging", () => {
    const merged = mergeLayers({ providers: ["github", "opencode"] }, { providers: ["devin"] });

    expect(merged.providers).toEqual(["devin"]);
  });

  it("lets an empty project list switch every provider off", () => {
    expect(mergeLayers({ providers: ["github"] }, { providers: [] }).providers).toEqual([]);
  });

  it("takes skipTrust from the user layer only", () => {
    expect(mergeLayers({ skipTrust: true }, {}).skipTrust).toBe(true);
    expect(mergeLayers({}, { skipTrust: true }).skipTrust).toBe(false);
  });
});

describe("loadUserLayer", () => {
  it("reads the agentSources key from the user config", async () => {
    await installUserConfig("user-skiptrust.json");

    const { layer, warnings } = await loadUserLayer();

    expect(layer).toEqual({ providers: ["github"], skipTrust: true });
    expect(warnings).toEqual([]);
  });

  it("returns an empty layer when there is no user config", async () => {
    await installUserConfig(undefined);

    expect(await loadUserLayer()).toEqual({ layer: {}, warnings: [] });
  });

  it("ignores other extensions' keys", async () => {
    await installUserConfig("other-extension-keys.json");

    const { layer, warnings } = await loadUserLayer();

    expect(layer).toEqual({ providers: ["github"] });
    expect(warnings).toEqual([]);
  });

  it("reports unknown providers and keeps the valid ones", async () => {
    await installUserConfig("unknown-provider.json");

    const { layer, warnings } = await loadUserLayer();

    expect(layer.providers).toEqual(["github", "devin"]);
    expect(warnings).toEqual([expect.stringContaining('"windsurf"')]);
  });

  it("reports duplicate providers", async () => {
    await installUserConfig("duplicate-provider.json");

    const { layer, warnings } = await loadUserLayer();

    expect(layer.providers).toEqual(["github", "devin"]);
    expect(warnings).toEqual([expect.stringContaining("duplicate")]);
  });

  it("reports a file that is not valid JSON", async () => {
    await installUserConfig("invalid-json.json");

    const { layer, warnings } = await loadUserLayer();

    expect(layer).toEqual({});
    expect(warnings).toEqual([expect.stringContaining("invalid JSON")]);
  });

  it("reports a file from a newer version", async () => {
    await installUserConfig("newer-version.json");

    const { layer, warnings } = await loadUserLayer();

    expect(layer).toEqual({});
    expect(warnings).toEqual([expect.stringContaining('"version" is 2')]);
  });
});

describe("loadProjectLayer", () => {
  it("reads the agentSources key from the project config", async () => {
    const cwd = await projectWithConfig("project-valid.json");

    expect(await loadProjectLayer(cwd)).toEqual({
      layer: { providers: ["devin", "github"] },
      warnings: [],
    });
  });

  it("returns an empty layer when the project has no config", async () => {
    const cwd = await projectWithConfig(undefined);

    expect(await loadProjectLayer(cwd)).toEqual({ layer: {}, warnings: [] });
  });

  it("ignores skipTrust in the project config and warns", async () => {
    const cwd = await projectWithConfig("project-skiptrust.json");

    const { layer, warnings } = await loadProjectLayer(cwd);

    expect(layer).toEqual({ providers: ["github"] });
    expect(warnings).toEqual([expect.stringContaining(`"${CONFIG_KEY}.skipTrust"`)]);
  });
});
