import { symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { describe, expect, it } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import { bashOverrideWarning, envOperations, isOwnSource, registerBashTool } from "./bash-tool.ts";
import { Redactor } from "./redactor.ts";
import { EnvState } from "./state.ts";

const { makeTempDir } = useTempDirs();
const posix = process.platform !== "win32";

describe("isOwnSource", () => {
  it("matches the same path and a symlink to it", async () => {
    const dir = await makeTempDir();
    const file = join(dir, "index.ts");
    await writeFile(file, "");
    const link = join(dir, "link.ts");
    await symlink(file, link);
    expect(isOwnSource(file, file)).toBe(true);
    expect(isOwnSource(link, file)).toBe(true);
  });

  it("matches a directory that contains the entry file", () => {
    expect(isOwnSource("/ext/env-loader", "/ext/env-loader/index.ts")).toBe(true);
  });

  it("does not match another extension, even with a similar prefix", () => {
    expect(isOwnSource("/ext/other/index.ts", "/ext/env-loader/index.ts")).toBe(false);
    expect(isOwnSource("/ext/env", "/ext/env-loader/index.ts")).toBe(false);
  });
});

describe("bashOverrideWarning", () => {
  const own = "/ext/env-loader/index.ts";
  const pi = (tools: { name: string; path: string }[]) =>
    ({
      getAllTools: () => tools.map((t) => ({ name: t.name, sourceInfo: { path: t.path } })),
    }) as unknown as ExtensionAPI;

  it("is silent when this extension provides bash", () => {
    expect(bashOverrideWarning(pi([{ name: "bash", path: own }]), own)).toBeUndefined();
  });

  it("is silent when bash is not registered at all", () => {
    expect(bashOverrideWarning(pi([{ name: "read", path: "/x" }]), own)).toBeUndefined();
  });

  it("names the extension that replaced bash", () => {
    expect(bashOverrideWarning(pi([{ name: "bash", path: "/other/ssh.ts" }]), own)).toContain(
      "/other/ssh.ts",
    );
  });
});

function stateWith(vars: Record<string, string>, secrets: Record<string, string> = {}): EnvState {
  const state = new EnvState();
  state.vars = new Map(Object.entries(vars));
  state.redactor = new Redactor(new Map(Object.entries(secrets)));
  return state;
}

function fakePi(settings: Record<string, unknown>) {
  const registered: Registered[] = [];
  const pi = {
    getSettings: () => settings,
    registerTool: (tool: Registered) => registered.push(tool),
  } as unknown as ExtensionAPI;
  return { pi, registered };
}

type Registered = { execute: (...args: unknown[]) => Promise<unknown> };

function sessionContext(cwd: string): ExtensionContext {
  return {
    cwd,
    sessionManager: { getSessionId: () => "test-session", getSessionFile: () => undefined },
  } as unknown as ExtensionContext;
}

async function callBash(
  tool: Registered | undefined,
  cwd: string,
  command: string,
): Promise<string> {
  const result = (await tool?.execute(
    "id",
    { command },
    undefined,
    undefined,
    sessionContext(cwd),
  )) as { content: { text: string }[] } | undefined;
  return (result?.content ?? []).map((part) => part.text).join("");
}

async function runBash(
  settings: Record<string, unknown>,
  state: EnvState,
  command: string,
  cwd: string,
): Promise<string> {
  const { pi, registered } = fakePi(settings);
  registerBashTool(pi, state);
  return callBash(registered[0], cwd, command);
}

describe.skipIf(!posix)("registerBashTool", () => {
  it("registers a tool named bash with the built-in description", () => {
    const { pi, registered } = fakePi({});
    registerBashTool(pi, stateWith({}));
    expect(registered).toHaveLength(1);
    expect(registered[0]).toMatchObject({
      name: "bash",
      description: expect.stringContaining("Execute a bash command"),
    });
  });

  it("injects variables and redacts secrets in the output", async () => {
    const state = stateWith(
      { API_TOKEN: "s3cr3t-value-123", HOST: "example.test" },
      { API_TOKEN: "s3cr3t-value-123" },
    );
    const out = await runBash({}, state, "echo $API_TOKEN $HOST", await makeTempDir());
    expect(out).toContain("[REDACTED:API_TOKEN] example.test");
    expect(out).not.toContain("s3cr3t-value-123");
  });

  it("runs in the session's directory, not the one Pi started in", async () => {
    const cwd = await makeTempDir();
    const out = await runBash({}, stateWith({}), "pwd -P", cwd);
    expect(out.trim()).toBe(await import("node:fs/promises").then((fs) => fs.realpath(cwd)));
  });

  it("applies the shellCommandPrefix setting", async () => {
    const out = await runBash(
      { shellCommandPrefix: "echo from-prefix" },
      stateWith({}),
      "echo body",
      await makeTempDir(),
    );
    expect(out).toContain("from-prefix");
    expect(out).toContain("body");
  });

  it("reads the setting on each call, so changes apply without a reload", async () => {
    const settings: Record<string, unknown> = {};
    const { pi, registered } = fakePi(settings);
    registerBashTool(pi, stateWith({}));
    const cwd = await makeTempDir();
    expect(await callBash(registered[0], cwd, "true")).not.toContain("later");
    settings.shellCommandPrefix = "echo later";
    expect(await callBash(registered[0], cwd, "true")).toContain("later");
  });

  it("keeps Pi's session variables", async () => {
    const out = await runBash({}, stateWith({}), "echo $PI_SESSION_ID", await makeTempDir());
    expect(out.trim()).toBe("test-session");
  });

  it("uses the shellPath setting", async () => {
    const out = await runBash(
      { shellPath: "/bin/sh" },
      stateWith({}),
      "echo $0",
      await makeTempDir(),
    );
    expect(out.trim()).toBe("/bin/sh");
  });
});

describe.skipIf(!posix)("envOperations", () => {
  it("uses the shellPath setting for ! commands", async () => {
    const pi = { getSettings: () => ({ shellPath: "/bin/sh" }) } as unknown as ExtensionAPI;
    const output: string[] = [];
    await envOperations(pi, stateWith({})).exec("echo $0", await makeTempDir(), {
      onData: (data) => output.push(data.toString()),
    });
    expect(output.join("").trim()).toBe("/bin/sh");
  });

  it("injects variables for ! commands", async () => {
    const pi = { getSettings: () => ({}) } as unknown as ExtensionAPI;
    const output: string[] = [];
    await envOperations(pi, stateWith({ GREETING: "hi" })).exec(
      "echo $GREETING",
      await makeTempDir(),
      {
        onData: (data) => output.push(data.toString()),
      },
    );
    expect(output.join("").trim()).toBe("hi");
  });
});
