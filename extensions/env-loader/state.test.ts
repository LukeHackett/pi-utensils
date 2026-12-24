import { chmod, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import { EnvState } from "./state.ts";

const { makeTempDir } = useTempDirs();
let agentDir: string;

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const jwt = (exp: number) => `${encode({ alg: "none" })}.${encode({ exp })}.c2ln`;

beforeEach(async () => {
  agentDir = await makeTempDir();
  vi.stubEnv("PI_CODING_AGENT_DIR", agentDir);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function writeEnv(text: string, mode = 0o600) {
  const path = join(agentDir, "env");
  await writeFile(path, text, { mode });
  await chmod(path, mode);
}

async function writeConfig(section: unknown) {
  await writeFile(join(agentDir, "pi-utensils.json"), JSON.stringify({ envLoader: section }));
}

async function loaded(): Promise<EnvState> {
  const state = new EnvState();
  await state.load();
  return state;
}

describe("EnvState.load", () => {
  it("reports a missing file and injects nothing", async () => {
    const state = await loaded();
    expect(state.kind).toBe("missing");
    expect(state.vars.size).toBe(0);
    expect(state.redactor.active).toBe(false);
    expect(state.warnings).toEqual([`no env file at ${join(agentDir, "env")}`]);
  });

  it("reports an unreadable file and injects nothing", async () => {
    await mkdir(join(agentDir, "env"));
    const state = await loaded();
    expect(state.kind).toBe("error");
    expect(state.warnings.at(-1)).toMatch(/cannot read .*env \(EISDIR\)/);
    expect(state.vars.size).toBe(0);
  });

  it("loads variables and classifies them", async () => {
    await writeEnv("API_TOKEN=abcdef123\nBASE_URL=https://x\nSHORT_KEY=abc\n");
    const state = await loaded();
    expect(state.kind).toBe("ok");
    expect(Object.fromEntries(state.vars)).toEqual({
      API_TOKEN: "abcdef123",
      BASE_URL: "https://x",
      SHORT_KEY: "abc",
    });
    expect(state.entries.map((e) => [e.key, e.mode])).toEqual([
      ["API_TOKEN", "redacted"],
      ["BASE_URL", "exposed"],
      ["SHORT_KEY", "short"],
    ]);
    expect(state.redactor.redact("abcdef123 https://x abc")).toBe(
      "[REDACTED:API_TOKEN] https://x abc",
    );
  });

  it("redacts values that look like JWTs whatever the name", async () => {
    await writeEnv(`SESSION=${jwt(2_000_000_000)}\n`);
    const state = await loaded();
    expect(state.entries[0]).toMatchObject({ mode: "redacted", expiresAt: 2_000_000_000_000 });
  });

  it("applies redact and expose from the config", async () => {
    await writeConfig({ redact: ["PLAIN"], expose: ["API_TOKEN"] });
    await writeEnv("PLAIN=abcdef123\nAPI_TOKEN=abcdef123\n");
    const state = await loaded();
    expect(state.entries.map((e) => [e.key, e.mode])).toEqual([
      ["PLAIN", "redacted"],
      ["API_TOKEN", "exposed"],
    ]);
  });

  it("redacts an explicitly listed key even when the value is short", async () => {
    await writeConfig({ redact: ["PIN"] });
    await writeEnv("PIN=1234\nOTHER_KEY=1234\n");
    const state = await loaded();
    expect(state.entries.map((e) => e.mode)).toEqual(["redacted", "short"]);
  });

  it("honours minRedactLength", async () => {
    await writeConfig({ minRedactLength: 2 });
    await writeEnv("SHORT_KEY=abc\n");
    expect((await loaded()).entries[0]?.mode).toBe("redacted");
  });

  it("reads the env file from the configured path", async () => {
    const other = join(agentDir, "elsewhere");
    await writeFile(other, "A=1\n", { mode: 0o600 });
    await writeConfig({ path: other });
    expect((await loaded()).vars.get("A")).toBe("1");
  });

  it("warns about parse errors without including values", async () => {
    await writeEnv("A=1\nbad line with secret\n");
    const state = await loaded();
    expect(state.warnings).toEqual(["line 2: expected KEY=value"]);
    expect(state.vars.get("A")).toBe("1");
  });

  it.skipIf(process.platform === "win32")("warns when the file is readable by others", async () => {
    await writeEnv("A=1\n", 0o644);
    expect((await loaded()).warnings[0]).toContain("readable by other users");
  });

  it("keeps config warnings", async () => {
    await writeConfig("nope");
    await writeEnv("A=1\n");
    expect((await loaded()).warnings[0]).toContain("expected an object");
  });

  it("drops earlier values when reloaded after the file disappears", async () => {
    await writeEnv("API_TOKEN=abcdef123\n");
    const state = await loaded();
    await mkdir(join(agentDir, "gone"));
    await writeConfig({ path: join(agentDir, "gone", "env") });
    await state.load();
    expect(state.kind).toBe("missing");
    expect(state.vars.size).toBe(0);
    expect(state.redactor.active).toBe(false);
  });
});

describe("EnvState.load while reloading", () => {
  it("keeps redacting and injecting until the new state is ready", async () => {
    await writeEnv("API_TOKEN=abcdef123\n");
    const state = await loaded();
    const reload = state.load();
    expect(state.redactor.redact("abcdef123")).toBe("[REDACTED:API_TOKEN]");
    expect(state.vars.get("API_TOKEN")).toBe("abcdef123");
    await writeEnv("API_TOKEN=zzzzzz999\n");
    await reload;
    const second = state.load();
    expect(state.redactor.redact("zzzzzz999")).toBe("[REDACTED:API_TOKEN]");
    await second;
  });

  it("switches to nothing at once when the file has gone", async () => {
    await writeEnv("API_TOKEN=abcdef123\n");
    const state = await loaded();
    await writeConfig({ path: join(agentDir, "gone") });
    await state.load();
    expect(state.kind).toBe("missing");
    expect(state.redactor.active).toBe(false);
    expect(state.vars.size).toBe(0);
  });
});

describe("EnvState.clear", () => {
  it("removes everything", async () => {
    await writeEnv("API_TOKEN=abcdef123\n");
    const state = await loaded();
    state.clear();
    expect(state.vars.size).toBe(0);
    expect(state.entries).toEqual([]);
    expect(state.redactor.active).toBe(false);
    expect(state.loadedAt).toBeUndefined();
    expect(state.warnings).toEqual([]);
  });
});

describe("EnvState.expiryWarnings", () => {
  const now = Date.UTC(2030, 0, 10);
  const seconds = (ms: number) => Math.floor(ms / 1000);
  const day = 86_400_000;

  it("flags expired and soon-to-expire tokens only", async () => {
    await writeEnv(
      [
        `OLD=${jwt(seconds(now - day))}`,
        `SOON=${jwt(seconds(now + day))}`,
        `LATER=${jwt(seconds(now + 30 * day))}`,
        "PLAIN=x",
      ].join("\n"),
    );
    const warnings = (await loaded()).expiryWarnings(now);
    expect(warnings.map((w) => [w.key, w.expired])).toEqual([
      ["OLD", true],
      ["SOON", false],
    ]);
  });

  it("uses expiryWarnDays from the config", async () => {
    await writeConfig({ expiryWarnDays: 60 });
    await writeEnv(`LATER=${jwt(seconds(now + 30 * day))}\n`);
    expect((await loaded()).expiryWarnings(now)).toHaveLength(1);
  });
});
