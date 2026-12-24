import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import {
  applyProjectSettings,
  CONFIG_KEY,
  defaultConfig,
  defaultEnvPath,
  expandHome,
  loadConfig,
  parseConfig,
  parseProjectConfig,
} from "./config.ts";

const { makeTempDir } = useTempDirs();
let agentDir: string;

beforeEach(async () => {
  agentDir = await makeTempDir();
  vi.stubEnv("PI_CODING_AGENT_DIR", agentDir);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("expandHome", () => {
  it("expands ~ and ~/ only", () => {
    expect(expandHome("~")).toBe(homedir());
    expect(expandHome("~/x")).toBe(join(homedir(), "x"));
    expect(expandHome("~other/x")).toBe("~other/x");
    expect(expandHome("/abs")).toBe("/abs");
  });
});

describe("defaults", () => {
  it("puts the env file in the agent directory", () => {
    expect(defaultEnvPath()).toBe(join(agentDir, "env"));
    expect(defaultConfig()).toEqual({
      path: join(agentDir, "env"),
      redact: [],
      expose: [],
      minRedactLength: 6,
      expiryWarnDays: 3,
    });
  });
});

describe("parseConfig", () => {
  it("returns defaults without warnings when the section is absent", () => {
    expect(parseConfig(undefined, "f")).toEqual({ config: defaultConfig(), warnings: [] });
  });

  it("applies valid values", () => {
    const { config, warnings } = parseConfig(
      {
        path: "~/secrets/env",
        redact: ["A"],
        expose: ["B"],
        minRedactLength: 0,
        expiryWarnDays: 7,
      },
      "f",
    );
    expect(config).toEqual({
      path: join(homedir(), "secrets", "env"),
      redact: ["A"],
      expose: ["B"],
      minRedactLength: 0,
      expiryWarnDays: 7,
    });
    expect(warnings).toEqual([]);
  });

  it("resolves a relative path against the agent directory, wherever Pi was started", () => {
    expect(parseConfig({ path: "secrets/env" }, "f").config.path).toBe(
      join(agentDir, "secrets", "env"),
    );
    expect(parseConfig({ path: "../env2" }, "f").config.path).toBe(join(agentDir, "..", "env2"));
  });

  it("warns and keeps defaults for an invalid section", () => {
    const { config, warnings } = parseConfig([], "f");
    expect(config).toEqual(defaultConfig());
    expect(warnings).toEqual([`Ignoring "${CONFIG_KEY}" in f: expected an object`]);
  });

  it("warns about each invalid field and keeps the rest", () => {
    const { config, warnings } = parseConfig(
      { path: " ", redact: [1], expose: "x", minRedactLength: -1, expiryWarnDays: "3" },
      "f",
    );
    expect(config).toEqual(defaultConfig());
    expect(warnings).toHaveLength(5);
  });
});

describe("loadConfig", () => {
  it("returns defaults when there is no config file", async () => {
    expect(await loadConfig()).toEqual({ config: defaultConfig(), warnings: [] });
  });

  it("reads the envLoader section of the user config", async () => {
    await writeFile(
      join(agentDir, "pi-utensils.json"),
      JSON.stringify({ version: 1, [CONFIG_KEY]: { redact: ["A"] }, other: {} }),
    );
    expect((await loadConfig()).config.redact).toEqual(["A"]);
  });

  it("passes file-level warnings through", async () => {
    await writeFile(join(agentDir, "pi-utensils.json"), "{nope");
    const { config, warnings } = await loadConfig();
    expect(config).toEqual(defaultConfig());
    expect(warnings[0]).toContain("invalid JSON");
  });
});

describe("parseProjectConfig", () => {
  it("accepts the settings a project may apply", () => {
    expect(
      parseProjectConfig({ redact: ["A"], minRedactLength: 3, expiryWarnDays: 9 }, "p"),
    ).toEqual({
      settings: { redact: ["A"], minRedactLength: 3, expiryWarnDays: 9 },
      warnings: [],
    });
  });

  it.each(["path", "expose"])("ignores %s with a warning that names the user config", (field) => {
    const value = field === "path" ? "/x/env" : ["A"];
    const { settings, warnings } = parseProjectConfig({ [field]: value }, "p");
    expect(settings).toEqual({});
    expect(warnings).toEqual([
      expect.stringContaining(
        `Ignoring "${CONFIG_KEY}.${field}" in p: it only applies in your user config (`,
      ),
    ]);
  });

  it("keeps validation warnings", () => {
    expect(parseProjectConfig({ redact: "A" }, "p").warnings).toHaveLength(1);
    expect(parseProjectConfig(undefined, "p")).toEqual({ settings: {}, warnings: [] });
  });
});

describe("applyProjectSettings", () => {
  const base = { ...defaultConfig(), redact: ["A"], minRedactLength: 6 };

  it("adds project names to the user's list without duplicates", () => {
    const { config } = applyProjectSettings(base, { redact: ["A", "B"] }, "p");
    expect(config.redact).toEqual(["A", "B"]);
  });

  it("lets a project lower the minimum length", () => {
    const { config, warnings } = applyProjectSettings(base, { minRedactLength: 2 }, "p");
    expect(config.minRedactLength).toBe(2);
    expect(warnings).toEqual([]);
  });

  it("ignores a higher minimum length with a warning", () => {
    const { config, warnings } = applyProjectSettings(base, { minRedactLength: 20 }, "p");
    expect(config.minRedactLength).toBe(6);
    expect(warnings).toEqual([expect.stringContaining("a project can only lower it")]);
  });

  it("takes the project's warning period and leaves everything else", () => {
    const { config } = applyProjectSettings(base, { expiryWarnDays: 14 }, "p");
    expect(config).toEqual({ ...base, expiryWarnDays: 14 });
  });
});

describe("loadConfig with a project", () => {
  async function projectWith(section: unknown): Promise<string> {
    const cwd = await makeTempDir();
    await mkdir(join(cwd, ".pi"), { recursive: true });
    await writeFile(join(cwd, ".pi", "pi-utensils.json"), JSON.stringify({ envLoader: section }));
    return cwd;
  }

  it("combines the user and project layers for a trusted project", async () => {
    await writeFile(
      join(agentDir, "pi-utensils.json"),
      JSON.stringify({ envLoader: { redact: ["A"], expiryWarnDays: 1 } }),
    );
    const cwd = await projectWith({ redact: ["B"], expose: ["C"], expiryWarnDays: 5 });
    const { config, warnings } = await loadConfig({ cwd, trusted: true });
    expect(config.redact).toEqual(["A", "B"]);
    expect(config.expose).toEqual([]);
    expect(config.expiryWarnDays).toBe(5);
    expect(warnings).toEqual([expect.stringContaining(`"${CONFIG_KEY}.expose"`)]);
  });

  it("does not apply an untrusted project's config and says why", async () => {
    const cwd = await projectWith({ redact: ["B"] });
    const { config, warnings } = await loadConfig({ cwd, trusted: false });
    expect(config.redact).toEqual([]);
    expect(warnings).toEqual([expect.stringContaining("because this project is not trusted")]);
    expect(warnings[0]).toContain("restart Pi");
  });

  it("stays quiet for an untrusted project that has no settings for us", async () => {
    const cwd = await makeTempDir();
    expect(await loadConfig({ cwd, trusted: false })).toEqual({
      config: defaultConfig(),
      warnings: [],
    });
  });

  it("reports an unreadable project file", async () => {
    const cwd = await makeTempDir();
    await mkdir(join(cwd, ".pi"), { recursive: true });
    await writeFile(join(cwd, ".pi", "pi-utensils.json"), "{nope");
    const { warnings } = await loadConfig({ cwd, trusted: true });
    expect(warnings[0]).toContain("invalid JSON");
  });

  it("ignores the project entirely when none is given", async () => {
    await projectWith({ redact: ["B"] });
    expect((await loadConfig()).config.redact).toEqual([]);
  });
});
