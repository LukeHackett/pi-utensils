import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CONFIG_DIR_NAME } from "@earendil-works/pi-coding-agent";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fixturePath, useTempDirs } from "../../test/support/fixtures.ts";
import {
  CONFIG_FILE_NAME,
  isRecord,
  projectConfigPath,
  readConfigFile,
  userConfigPath,
} from "./index.ts";

const configFixture = (name: string) => fixturePath("agent-sources", "configs", name);

const { makeTempDir } = useTempDirs();

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("config paths", () => {
  it("puts the project config in the project's Pi config directory", () => {
    expect(projectConfigPath("/work/repo")).toBe(
      join("/work/repo", CONFIG_DIR_NAME, CONFIG_FILE_NAME),
    );
  });

  it("puts the user config in the agent directory", async () => {
    const agentDir = await makeTempDir();
    vi.stubEnv("PI_CODING_AGENT_DIR", agentDir);

    expect(userConfigPath()).toBe(join(agentDir, CONFIG_FILE_NAME));
  });
});

describe("readConfigFile", () => {
  it("returns nothing and no warnings when the file does not exist", async () => {
    const dir = await makeTempDir();

    const result = await readConfigFile(join(dir, "missing.json"));

    expect(result.sections).toEqual({});
    expect(result.warnings).toEqual([]);
  });

  it("treats a path below a plain file as a missing file", async () => {
    const dir = await makeTempDir();
    await writeFile(join(dir, "plain-file"), "x");

    const result = await readConfigFile(join(dir, "plain-file", CONFIG_FILE_NAME));

    expect(result.sections).toEqual({});
    expect(result.warnings).toEqual([]);
  });

  it("returns every top-level key except version", async () => {
    const result = await readConfigFile(configFixture("user-valid.json"));

    expect(result.sections).toEqual({
      agentSources: { providers: ["github", "opencode"], skipTrust: false },
    });
    expect(result.warnings).toEqual([]);
  });

  it("leaves keys that belong to other extensions untouched", async () => {
    const result = await readConfigFile(configFixture("other-extension-keys.json"));

    expect(result.sections).toEqual({
      somethingElse: "ignored",
      otherExtension: { enabled: true },
      agentSources: { providers: ["github"] },
    });
  });

  it("treats a missing version as version 1", async () => {
    const dir = await makeTempDir();
    const path = join(dir, CONFIG_FILE_NAME);
    await writeFile(path, JSON.stringify({ agentSources: { providers: ["github"] } }));

    const result = await readConfigFile(path);

    expect(result.sections).toEqual({ agentSources: { providers: ["github"] } });
    expect(result.warnings).toEqual([]);
  });

  it("ignores a file from a newer version and says so", async () => {
    const result = await readConfigFile(configFixture("newer-version.json"));

    expect(result.sections).toEqual({});
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("newer-version.json");
    expect(result.warnings[0]).toContain('"version" is 2');
  });

  it.each([["one"], [0], [-1], [1.5], [null], [true]])(
    "ignores a file whose version is %j",
    async (version) => {
      const dir = await makeTempDir();
      const path = join(dir, CONFIG_FILE_NAME);
      await writeFile(path, JSON.stringify({ version, agentSources: {} }));

      const result = await readConfigFile(path);

      expect(result.sections).toEqual({});
      expect(result.warnings).toEqual([expect.stringContaining('"version" must be')]);
    },
  );

  it("ignores a file that is not valid JSON and says so", async () => {
    const result = await readConfigFile(configFixture("invalid-json.json"));

    expect(result.sections).toEqual({});
    expect(result.warnings).toEqual([expect.stringContaining("invalid JSON")]);
  });

  it.each([["[]"], ['"text"'], ["42"], ["null"]])(
    "ignores a file whose top level is %s",
    async (contents) => {
      const dir = await makeTempDir();
      const path = join(dir, CONFIG_FILE_NAME);
      await writeFile(path, contents);

      const result = await readConfigFile(path);

      expect(result.sections).toEqual({});
      expect(result.warnings).toEqual([expect.stringContaining("expected a JSON object")]);
    },
  );

  it("accepts a file that starts with a byte order mark", async () => {
    const dir = await makeTempDir();
    const path = join(dir, CONFIG_FILE_NAME);
    await writeFile(
      path,
      `\uFEFF${JSON.stringify({ version: 1, agentSources: { providers: [] } })}`,
    );

    const result = await readConfigFile(path);

    expect(result.sections).toEqual({ agentSources: { providers: [] } });
    expect(result.warnings).toEqual([]);
  });

  it("warns instead of throwing when the path cannot be read as a file", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "a-directory");
    await mkdir(path);

    const result = await readConfigFile(path);

    expect(result.sections).toEqual({});
    expect(result.warnings).toEqual([expect.stringContaining("Could not read")]);
  });
});

describe("isRecord", () => {
  it("accepts plain objects only", () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord("text")).toBe(false);
  });
});
