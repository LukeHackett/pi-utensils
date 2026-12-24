import { chmod, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import envLoader from "./index.ts";

const { makeTempDir } = useTempDirs();

// biome-ignore lint/suspicious/noExplicitAny: handlers have per-event types that the fake ignores
type Handler = (event: any, ctx: any) => any;

interface Harness {
  allTools: { name: string; sourceInfo: { path: string } }[];
  agentDir: string;
  handlers: Map<string, Handler>;
  tools: { name: string }[];
  command: { handler: Handler; getArgumentCompletions: (prefix: string) => unknown };
  notify: ReturnType<typeof vi.fn>;
  ctx: ExtensionContext;
  noUiCtx: ExtensionContext;
  start(): Promise<void>;
}

const SECRET = "s3cr3t-value-123";

async function harness(envText?: string): Promise<Harness> {
  const agentDir = await makeTempDir();
  vi.stubEnv("PI_CODING_AGENT_DIR", agentDir);
  if (envText !== undefined) {
    await writeFile(join(agentDir, "env"), envText);
    await chmod(join(agentDir, "env"), 0o600);
  }
  const handlers = new Map<string, Handler>();
  const allTools = [
    { name: "bash", sourceInfo: { path: fileURLToPath(new URL("./index.ts", import.meta.url)) } },
  ];
  const tools: { name: string }[] = [];
  let command: Harness["command"] | undefined;
  const pi = {
    on: (name: string, handler: Handler) => handlers.set(name, handler),
    registerTool: (tool: { name: string }) => tools.push(tool),
    getSettings: () => ({}),
    getAllTools: () => allTools,
    registerCommand: (_name: string, options: Harness["command"]) => {
      command = options;
    },
  } as unknown as ExtensionAPI;
  envLoader(pi);
  const notify = vi.fn();
  const ctx = {
    hasUI: true,
    cwd: agentDir,
    isProjectTrusted: () => true,
    ui: { notify, theme: { fg: (_c: string, t: string) => t } },
  } as unknown as ExtensionContext;
  const noUiCtx = {
    hasUI: false,
    cwd: agentDir,
    isProjectTrusted: () => true,
  } as unknown as ExtensionContext;
  return {
    agentDir,
    allTools,
    handlers,
    tools,
    command: command as Harness["command"],
    notify,
    ctx,
    noUiCtx,
    start: async () => {
      await handlers.get("session_start")?.({ type: "session_start" }, ctx);
    },
  };
}

beforeEach(() => {
  vi.stubEnv("HOME", process.env.HOME ?? "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const textResult = (text: string, extra: Record<string, unknown> = {}) => ({
  toolName: "read",
  input: {},
  content: [{ type: "text", text }],
  isError: false,
  ...extra,
});

describe("registration", () => {
  it("registers the bash tool, the command and the event handlers", async () => {
    const h = await harness();
    expect(h.tools.map((t) => t.name)).toEqual(["bash"]);
    expect([...h.handlers.keys()].sort()).toEqual([
      "session_shutdown",
      "session_start",
      "tool_call",
      "tool_result",
      "user_bash",
    ]);
  });
});

describe("session_start", () => {
  it("warns when the env file is missing", async () => {
    const h = await harness();
    await h.start();
    expect(h.notify).toHaveBeenCalledWith(
      expect.stringMatching(/^env:\n- no env file at /),
      "warning",
    );
  });

  it("stays quiet when the file loads cleanly", async () => {
    const h = await harness("A=1\n");
    await h.start();
    expect(h.notify).not.toHaveBeenCalled();
  });

  it("warns about expiring tokens", async () => {
    const enc = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
    const token = `${enc({ alg: "x" })}.${enc({ exp: 1 })}.c2ln`;
    const h = await harness(`T=${token}\n`);
    await h.start();
    expect(h.notify).toHaveBeenCalledWith(expect.stringMatching(/^env:\n- T expired/), "warning");
  });

  it("warns when another extension has replaced the bash tool", async () => {
    const h = await harness("A=1\n");
    h.allTools[0] = { name: "bash", sourceInfo: { path: "/other/ssh.ts" } };
    await h.start();
    expect(h.notify).toHaveBeenCalledWith(
      expect.stringContaining("the bash tool is provided by /other/ssh.ts"),
      "warning",
    );
  });

  it("lists every warning in one notification", async () => {
    const h = await harness("A=1\nbad line\n");
    await chmod(join(h.agentDir, "env"), 0o644);
    await h.start();
    expect(h.notify).toHaveBeenCalledTimes(1);
    const message = String(h.notify.mock.calls[0]?.[0]);
    expect(message).toContain("- line 2: expected KEY=value");
    if (process.platform !== "win32") {
      expect(message).toContain("readable by other users");
    }
  });

  it("writes warnings to stderr without a UI", async () => {
    const h = await harness();
    const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    await h.handlers.get("session_start")?.({}, h.noUiCtx);
    expect(h.notify).not.toHaveBeenCalled();
    expect(write).toHaveBeenCalledWith(expect.stringMatching(/^env: no env file at /));
    write.mockRestore();
  });

  it("applies a trusted project's config and reports ignored settings", async () => {
    const h = await harness("PLAIN=abcdef123\n");
    await mkdir(join(h.agentDir, ".pi"), { recursive: true });
    await writeFile(
      join(h.agentDir, ".pi", "pi-utensils.json"),
      JSON.stringify({ envLoader: { redact: ["PLAIN"], expose: ["PLAIN"] } }),
    );
    await h.start();
    const out = await h.handlers.get("tool_result")?.(textResult("x abcdef123"), h.ctx);
    expect(out.content[0].text).toBe("x [REDACTED:PLAIN]");
    expect(h.notify).toHaveBeenCalledWith(
      expect.stringContaining('Ignoring "envLoader.expose"'),
      "warning",
    );
  });

  it("skips an untrusted project's config and says so", async () => {
    const h = await harness("PLAIN=abcdef123\n");
    await mkdir(join(h.agentDir, ".pi"), { recursive: true });
    await writeFile(
      join(h.agentDir, ".pi", "pi-utensils.json"),
      JSON.stringify({ envLoader: { redact: ["PLAIN"] } }),
    );
    const untrusted = { ...h.ctx, isProjectTrusted: () => false } as ExtensionContext;
    await h.handlers.get("session_start")?.({}, untrusted);
    expect(await h.handlers.get("tool_result")?.(textResult("x abcdef123"), h.ctx)).toBeUndefined();
    expect(h.notify).toHaveBeenCalledWith(
      expect.stringContaining("because this project is not trusted"),
      "warning",
    );
  });
});

describe("tool_call guard", () => {
  const call = (h: Harness, event: Record<string, unknown>, ctx = h.ctx) =>
    h.handlers.get("tool_call")?.(event, ctx);

  it("blocks reading the env file and tells the user", async () => {
    const h = await harness("A=1\n");
    await h.start();
    const result = await call(h, {
      toolName: "read",
      input: { path: join(h.agentDir, "env") },
    });
    expect(result).toMatchObject({
      block: true,
      reason: expect.stringContaining("path is protected"),
    });
    expect(h.notify).toHaveBeenCalledWith(expect.stringContaining("blocked read"), "warning");
  });

  it("blocks bash commands that dump the environment, even without a UI", async () => {
    const h = await harness("A=1\n");
    await h.start();
    const result = await call(h, { toolName: "bash", input: { command: "printenv" } }, h.noUiCtx);
    expect(result).toMatchObject({ block: true });
  });

  it("follows the env path from the config after loading", async () => {
    const h = await harness();
    const custom = join(h.agentDir, "custom-env");
    await writeFile(custom, "A=1\n");
    await writeFile(
      join(h.agentDir, "pi-utensils.json"),
      JSON.stringify({ envLoader: { path: custom } }),
    );
    await h.start();
    expect(await call(h, { toolName: "read", input: { path: custom } })).toMatchObject({
      block: true,
    });
  });

  it("blocks writes to the settings file but lets the model read it", async () => {
    const h = await harness("A=1\n");
    await h.start();
    const settings = join(h.agentDir, "pi-utensils.json");
    for (const toolName of ["write", "edit"]) {
      const blocked = await call(h, { toolName, input: { path: settings } });
      expect(blocked).toMatchObject({
        block: true,
        reason: expect.stringContaining("settings file cannot be changed"),
      });
    }
    expect(await call(h, { toolName: "read", input: { path: settings } })).toBeUndefined();
    expect(
      await call(h, { toolName: "bash", input: { command: `cat ${settings}` } }),
    ).toBeUndefined();
    expect(
      await call(h, { toolName: "bash", input: { command: `sed -i s/a/b/ ${settings}` } }),
    ).toMatchObject({ block: true, reason: expect.stringContaining("settings file") });
  });

  it("allows ordinary calls", async () => {
    const h = await harness("A=1\n");
    await h.start();
    expect(await call(h, { toolName: "bash", input: { command: "ls" } })).toBeUndefined();
    expect(await call(h, { toolName: "read", input: { path: "README.md" } })).toBeUndefined();
  });
});

describe("tool_result redaction", () => {
  const result = (h: Harness, event: Record<string, unknown>) =>
    h.handlers.get("tool_result")?.(event, h.ctx);

  it("redacts secrets in text, structured content and details", async () => {
    const h = await harness(`API_TOKEN=${SECRET}\n`);
    await h.start();
    const out = await result(
      h,
      textResult(`leak ${SECRET}`, {
        structuredContent: { v: SECRET },
        details: { note: [SECRET] },
      }),
    );
    expect(out).toEqual({
      content: [{ type: "text", text: "leak [REDACTED:API_TOKEN]" }],
      structuredContent: { v: "[REDACTED:API_TOKEN]" },
      details: { note: ["[REDACTED:API_TOKEN]"] },
    });
  });

  it("leaves non-text parts alone", async () => {
    const h = await harness(`API_TOKEN=${SECRET}\n`);
    await h.start();
    const image = { type: "image", data: "x", mimeType: "image/png" };
    const out = await result(h, {
      ...textResult(SECRET),
      content: [image, { type: "text", text: SECRET }],
    });
    expect(out.content[0]).toBe(image);
  });

  it("returns nothing when there is nothing to change", async () => {
    const h = await harness(`API_TOKEN=${SECRET}\n`);
    await h.start();
    expect(await result(h, textResult("clean"))).toBeUndefined();
  });

  it("does nothing without secrets, except filtering searches", async () => {
    const h = await harness("PLAIN=1\n");
    await h.start();
    expect(await result(h, textResult("anything"))).toBeUndefined();
  });

  it("drops lines from the env file in grep results, including directory searches", async () => {
    const h = await harness("PLAIN=1\n");
    await h.start();
    const out = await result(h, {
      toolName: "grep",
      input: { path: h.agentDir },
      content: [{ type: "text", text: "env:1: PLAIN=1\nother.txt:2: hi" }],
      isError: false,
    });
    expect(out.content).toEqual([{ type: "text", text: "other.txt:2: hi" }]);
  });

  it("withholds output when redaction fails", async () => {
    const h = await harness(`API_TOKEN=${SECRET}\n`);
    await h.start();
    const out = await result(h, { toolName: "read", input: {}, content: null, isError: false });
    expect(out).toEqual({
      content: [{ type: "text", text: "[output withheld: env redaction failed]" }],
      isError: true,
    });
  });
});

describe("user_bash", () => {
  it("does nothing when nothing is loaded", async () => {
    const h = await harness();
    await h.start();
    expect(h.handlers.get("user_bash")?.({}, h.ctx)).toBeUndefined();
  });

  it("supplies the wrapped operations when variables are loaded", async () => {
    const h = await harness("A=1\n");
    await h.start();
    expect(h.handlers.get("user_bash")?.({}, h.ctx)).toEqual({
      operations: { exec: expect.any(Function) },
    });
  });
});

describe("session_shutdown", () => {
  it("forgets loaded values", async () => {
    const h = await harness(`API_TOKEN=${SECRET}\n`);
    await h.start();
    h.handlers.get("session_shutdown")?.({}, h.ctx);
    expect(h.handlers.get("user_bash")?.({}, h.ctx)).toBeUndefined();
    expect(await h.handlers.get("tool_result")?.(textResult(SECRET), h.ctx)).toBeUndefined();
  });
});

describe("/env command", () => {
  it("completes sub-commands", async () => {
    const h = await harness();
    expect(h.command.getArgumentCompletions("r")).toEqual([{ value: "reload", label: "reload" }]);
    expect(h.command.getArgumentCompletions("")).toHaveLength(4);
    expect(h.command.getArgumentCompletions("d")).toEqual([{ value: "delete", label: "delete" }]);
    expect(h.command.getArgumentCompletions("x")).toBeNull();
  });

  it("lists names without values; list is the default", async () => {
    const h = await harness(`API_TOKEN=${SECRET}\n`);
    await h.start();
    await h.command.handler(undefined, h.ctx);
    await h.command.handler("list", h.ctx);
    expect(h.notify).toHaveBeenCalledTimes(2);
    for (const [message, level] of h.notify.mock.calls) {
      expect(message).toContain("API_TOKEN  redacted");
      expect(message).not.toContain(SECRET);
      expect(level).toBe("info");
    }
  });

  it("reloads the file and shows the result once", async () => {
    const h = await harness("A_ONE=1\n");
    await h.start();
    await writeFile(join(h.agentDir, "env"), "A_ONE=1\nA_TWO=2\n");
    await h.command.handler("reload", h.ctx);
    expect(h.notify).toHaveBeenCalledTimes(1);
    expect(h.notify.mock.calls[0]?.[0]).toContain("A_TWO");
  });

  it("warns when the file is missing", async () => {
    const h = await harness();
    await h.command.handler("reload", h.ctx);
    expect(h.notify).toHaveBeenCalledTimes(1);
    expect(h.notify.mock.calls[0]?.[1]).toBe("warning");
  });

  it("shows usage for an unknown sub-command", async () => {
    const h = await harness();
    await h.command.handler("nope", h.ctx);
    expect(h.notify).toHaveBeenCalledWith(
      "Usage: /env list | reload | set [NAME] | delete [NAME]",
      "warning",
    );
  });
});
