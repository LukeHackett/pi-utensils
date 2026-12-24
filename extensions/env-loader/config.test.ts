import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import {
  CONFIG_KEY,
  defaultConfig,
  defaultEnvPath,
  expandHome,
  loadConfig,
  parseConfig,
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

  it("ignores project config", async () => {
    const project = await makeTempDir();
    await mkdir(join(project, ".pi"), { recursive: true });
    await writeFile(
      join(project, ".pi", "pi-utensils.json"),
      JSON.stringify({ [CONFIG_KEY]: { expose: ["A"] } }),
    );
    vi.spyOn(process, "cwd").mockReturnValue(project);
    expect((await loadConfig()).config.expose).toEqual([]);
    vi.restoreAllMocks();
  });
});
