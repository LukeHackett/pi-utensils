import { chmod, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import { registerEnvCommand } from "./commands.ts";
import { EnvState } from "./state.ts";

const { makeTempDir } = useTempDirs();

const SECRET = "s3cr3t-value-123";

interface Ui {
  input: ReturnType<typeof vi.fn>;
  select: ReturnType<typeof vi.fn>;
  confirm: ReturnType<typeof vi.fn>;
  notify: ReturnType<typeof vi.fn>;
}

let agentDir: string;

beforeEach(async () => {
  agentDir = await makeTempDir();
  vi.stubEnv("PI_CODING_AGENT_DIR", agentDir);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function setup(initial?: string, answers: Partial<Record<keyof Ui, unknown[]>> = {}) {
  const envPath = join(agentDir, "env");
  if (initial !== undefined) {
    await writeFile(envPath, initial);
    await chmod(envPath, 0o600);
  }
  const state = new EnvState();
  await state.load();
  const queue = (values: unknown[] | undefined, fallback: unknown) => {
    const remaining = [...(values ?? [])];
    return vi.fn(async () => (remaining.length > 0 ? remaining.shift() : fallback));
  };
  const ui: Ui = {
    input: queue(answers.input, undefined),
    select: queue(answers.select, undefined),
    confirm: queue(answers.confirm, true),
    notify: vi.fn(),
  };
  let handler: ((args: string | undefined, ctx: ExtensionContext) => Promise<void>) | undefined;
  registerEnvCommand(
    {
      registerCommand: (_name: string, options: { handler: typeof handler }) => {
        handler = options.handler;
      },
    } as unknown as ExtensionAPI,
    { state, load: () => state.load() },
  );
  const ctx = { hasUI: true, ui: { ...ui, theme: { fg: (_c: string, t: string) => t } } };
  return {
    envPath,
    state,
    ui,
    run: (args: string | undefined, context?: ExtensionContext) =>
      (handler as NonNullable<typeof handler>)(args, context ?? (ctx as never)),
    read: () => readFile(envPath, "utf8"),
    messages: () => ui.notify.mock.calls.map((call) => String(call[0])),
  };
}

describe("/env set", () => {
  it("asks for a name and a value, then adds the variable and reloads", async () => {
    const s = await setup("A=1\n", { input: ["API_TOKEN", SECRET] });
    await s.run("set");
    expect(await s.read()).toBe(`A=1\nAPI_TOKEN=${SECRET}\n`);
    expect(s.state.vars.get("API_TOKEN")).toBe(SECRET);
    expect(s.state.redactor.redact(`x ${SECRET}`)).toBe("x [REDACTED:API_TOKEN]");
    expect(s.messages()).toEqual(["env: added API_TOKEN (redacted)"]);
    expect(s.ui.input.mock.calls.map((call) => call[0])).toEqual([
      "Set env variable: name",
      "Value for API_TOKEN",
    ]);
  });

  it("takes the name from the command line and skips the name prompt", async () => {
    const s = await setup("", { input: ["https://example.com"] });
    await s.run("set BASE_URL");
    expect(await s.read()).toBe("BASE_URL=https://example.com\n");
    expect(s.ui.input).toHaveBeenCalledTimes(1);
    expect(s.messages()).toEqual(["env: added BASE_URL (exposed)"]);
  });

  it("creates the file with owner-only permissions when it is missing", async () => {
    const s = await setup(undefined, { input: ["A", "1"] });
    expect(s.state.kind).toBe("missing");
    await s.run("set");
    expect(await s.read()).toBe("A=1\n");
    expect(s.state.kind).toBe("ok");
  });

  it("replaces an existing value after confirmation and keeps the rest", async () => {
    const s = await setup("# keep\nexport API_TOKEN=old-value-1\nB=2\n", {
      input: ["new value 1"],
    });
    await s.run("set API_TOKEN");
    expect(await s.read()).toBe('# keep\nexport API_TOKEN="new value 1"\nB=2\n');
    expect(s.ui.confirm.mock.calls[0]?.[0]).toBe("Replace API_TOKEN?");
    expect(s.messages()).toEqual(["env: replaced API_TOKEN (redacted)"]);
  });

  it("leaves the file alone when replacing is declined", async () => {
    const s = await setup("A=1\n", { input: ["2"], confirm: [false] });
    await s.run("set A");
    expect(await s.read()).toBe("A=1\n");
    expect(s.messages()).toEqual([]);
  });

  it("asks before storing an empty value", async () => {
    const declined = await setup("", { input: [""], confirm: [false] });
    await declined.run("set A");
    expect(await declined.read()).toBe("");
    const accepted = await setup("", { input: [""], confirm: [true] });
    await accepted.run("set A");
    expect(await accepted.read()).toBe("A=\n");
  });

  it("describes a short sensitive value as exposed", async () => {
    const s = await setup("", { input: ["abc"] });
    await s.run("set SHORT_KEY");
    expect(s.messages()).toEqual(["env: added SHORT_KEY (exposed, value too short to redact)"]);
  });

  it.each([
    ["PI_ANYTHING", "names starting with PI_ are reserved"],
    ["1BAD", "invalid variable name"],
    ["a-b", "invalid variable name"],
  ])("rejects the name %s", async (name, reason) => {
    const s = await setup("A=1\n");
    await s.run(`set ${name}`);
    const shown = /^\w+$/.test(name) ? `"${name}"` : "that name";
    expect(s.messages()).toEqual([`env: cannot set ${shown}: ${reason}`]);
    expect(s.ui.input).not.toHaveBeenCalled();
    expect(await s.read()).toBe("A=1\n");
  });

  it("does not echo a value that was typed as part of the name", async () => {
    for (const run of ["set API_TOKEN=abc123", "delete API_TOKEN=abc123"]) {
      const s = await setup("A=1\n");
      await s.run(run);
      expect(s.messages()).toHaveLength(1);
      expect(s.messages()[0]).not.toContain("abc123");
      expect(s.messages()[0]).not.toContain("API_TOKEN");
    }
    const prompted = await setup("A=1\n", { input: ["API_TOKEN=abc123"] });
    await prompted.run("set");
    expect(prompted.messages().join("\n")).not.toContain("abc123");
    expect(prompted.messages()[0]).toContain("Give the name only");
    expect(await prompted.read()).toBe("A=1\n");
  });

  it("stops quietly when the name or value prompt is cancelled", async () => {
    const noName = await setup("A=1\n", { input: [undefined] });
    await noName.run("set");
    const blankName = await setup("A=1\n", { input: ["  "] });
    await blankName.run("set");
    const noValue = await setup("A=1\n", { input: ["B", undefined] });
    await noValue.run("set");
    for (const s of [noName, blankName, noValue]) {
      expect(await s.read()).toBe("A=1\n");
      expect(s.messages()).toEqual([]);
    }
  });

  it("does not overwrite changes made while the dialogues were open", async () => {
    const s = await setup("A=1\n", { input: ["B", "2"] });
    s.ui.input
      .mockImplementationOnce(async () => "B")
      .mockImplementationOnce(async () => {
        await writeFile(s.envPath, "A=1\nC=3\n"); // edited by hand meanwhile
        return "2";
      });
    await s.run("set");
    expect(await s.read()).toBe("A=1\nC=3\nB=2\n");
  });

  it("never puts the value in a notification or on the command line", async () => {
    const s = await setup("", { input: ["API_TOKEN", SECRET] });
    await s.run("set");
    expect(s.messages().join("\n")).not.toContain(SECRET);
  });

  it("refuses a value given on the command line", async () => {
    const s = await setup("A=1\n");
    await s.run(`set API_TOKEN ${SECRET}`);
    expect(s.messages()).toHaveLength(1);
    expect(s.messages()[0]).toContain("Values are typed into the prompt");
    expect(s.messages()[0]).not.toContain(SECRET);
    expect(s.ui.input).not.toHaveBeenCalled();
    expect(await s.read()).toBe("A=1\n");
  });

  it("reports a write failure without values", async () => {
    const s = await setup("A=1\n", { input: ["B", SECRET] });
    s.state.config.path = join(agentDir, "env", "nested"); // parent is a file
    await s.run("set");
    expect(s.messages()).toHaveLength(1);
    expect(s.messages()[0]).toMatch(/^env: could not update .* \(\w+\)$/);
    expect(s.messages()[0]).not.toContain(SECRET);
  });

  it("needs a UI", async () => {
    const s = await setup("A=1\n");
    const notify = vi.fn();
    await s.run("set A", { hasUI: false, ui: { notify } } as unknown as ExtensionContext);
    expect(notify).toHaveBeenCalledWith("env: /env set needs an interactive UI", "warning");
  });
});

describe("/env delete", () => {
  it("offers the names from the file, then removes the chosen one and reloads", async () => {
    const s = await setup(`# c\nA_TOKEN=${SECRET}\nB=2\nC=3\n`, { select: ["B"] });
    await s.run("delete");
    expect(s.ui.select).toHaveBeenCalledWith("Delete which variable?", ["A_TOKEN", "B", "C"]);
    expect(JSON.stringify(s.ui.select.mock.calls)).not.toContain(SECRET);
    expect(await s.read()).toBe(`# c\nA_TOKEN=${SECRET}\nC=3\n`);
    expect(s.state.vars.has("B")).toBe(false);
    expect(s.messages()).toEqual(["env: deleted B"]);
  });

  it("takes the name from the command line and skips the selection", async () => {
    const s = await setup("A=1\nB=2\n");
    await s.run("delete A");
    expect(s.ui.select).not.toHaveBeenCalled();
    expect(await s.read()).toBe("B=2\n");
  });

  it("removes a multi-line value and its duplicates", async () => {
    const s = await setup('K="x\ny"\nA=1\nK=2\n', { select: ["K"] });
    await s.run("delete");
    expect(await s.read()).toBe("A=1\n");
  });

  it("keeps the file when the confirmation is declined or the selection cancelled", async () => {
    const declined = await setup("A=1\n", { select: ["A"], confirm: [false] });
    await declined.run("delete");
    const cancelled = await setup("A=1\n", { select: [undefined] });
    await cancelled.run("delete");
    for (const s of [declined, cancelled]) {
      expect(await s.read()).toBe("A=1\n");
      expect(s.messages()).toEqual([]);
    }
  });

  it("warns when the name is not defined", async () => {
    const s = await setup("A=1\n");
    await s.run("delete Z");
    expect(s.messages()).toEqual([`env: "Z" is not defined in ${s.envPath}`]);
  });

  it("warns when there is no file or nothing in it", async () => {
    const missing = await setup(undefined);
    await missing.run("delete");
    expect(missing.messages()).toEqual([`env: no env file at ${missing.envPath}`]);
    const empty = await setup("# only a comment\n");
    await empty.run("delete");
    expect(empty.messages()).toEqual(["env: no variables to delete"]);
  });

  it("warns when the variable disappears while the dialogues are open", async () => {
    const s = await setup("A=1\nB=2\n", { select: ["A"] });
    s.ui.confirm.mockImplementationOnce(async () => {
      await writeFile(s.envPath, "B=2\n");
      return true;
    });
    await s.run("delete");
    expect(s.messages()).toEqual([`env: A is no longer in ${s.envPath}`]);
    expect(await s.read()).toBe("B=2\n");
  });

  it("reports a failure without values", async () => {
    const s = await setup("A=1\n", { select: ["A"] });
    s.state.config.path = agentDir; // a directory, so reading fails
    await s.run("delete");
    expect(s.messages()[0]).toMatch(/^env: could not update .* \(EISDIR\)$/);
  });

  it("needs a UI and rejects extra arguments", async () => {
    const s = await setup("A=1\n");
    const notify = vi.fn();
    await s.run("delete", { hasUI: false, ui: { notify } } as unknown as ExtensionContext);
    expect(notify).toHaveBeenCalledWith("env: /env delete needs an interactive UI", "warning");
    await s.run("delete A B");
    expect(s.messages()[0]).toContain("takes at most a name");
  });
});
