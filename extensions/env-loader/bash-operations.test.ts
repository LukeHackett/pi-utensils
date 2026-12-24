import type { BashOperations } from "@earendil-works/pi-coding-agent";
import { describe, expect, it, vi } from "vitest";
import { createEnvOperations } from "./bash-operations.ts";
import { Redactor } from "./redactor.ts";
import { EnvState } from "./state.ts";

type ExecOptions = Parameters<BashOperations["exec"]>[2];

function stateWith(vars: Record<string, string>, secrets: Record<string, string> = {}): EnvState {
  const state = new EnvState();
  state.vars = new Map(Object.entries(vars));
  state.redactor = new Redactor(new Map(Object.entries(secrets)));
  return state;
}

function fakeLocal(chunks: string[] = [], fail?: Error) {
  const exec = vi.fn(async (_command: string, _cwd: string, options: ExecOptions) => {
    for (const chunk of chunks) {
      options.onData(Buffer.from(chunk));
    }
    if (fail) {
      throw fail;
    }
    return { exitCode: 0 };
  });
  return { local: { exec } as BashOperations, exec };
}

function run(ops: BashOperations, env?: NodeJS.ProcessEnv) {
  const output: string[] = [];
  const result = ops.exec("cmd", "/cwd", {
    onData: (data) => output.push(data.toString()),
    env,
  });
  return { result, output };
}

describe("createEnvOperations", () => {
  it("passes options through untouched when nothing is loaded", async () => {
    const { local, exec } = fakeLocal(["hi"]);
    const { result, output } = run(createEnvOperations(stateWith({}), local), { PATH: "/bin" });
    await result;
    expect(exec.mock.calls[0]?.[2].env).toEqual({ PATH: "/bin" });
    expect(output).toEqual(["hi"]);
  });

  it("adds the loaded variables to the child environment", async () => {
    const { local, exec } = fakeLocal();
    await run(createEnvOperations(stateWith({ A: "1" }), local), { PATH: "/bin", A: "old" }).result;
    expect(exec.mock.calls[0]?.[2].env).toEqual({ PATH: "/bin", A: "1" });
  });

  it("falls back to the process environment", async () => {
    const { local, exec } = fakeLocal();
    await run(createEnvOperations(stateWith({ A: "1" }), local)).result;
    expect(exec.mock.calls[0]?.[2].env).toMatchObject({ A: "1", PATH: process.env.PATH });
  });

  it("redacts output, including a secret split across chunks", async () => {
    const { local } = fakeLocal(["got s3cr3", "t-value ok"]);
    const state = stateWith({ K: "s3cr3t-value" }, { K: "s3cr3t-value" });
    const { result, output } = run(createEnvOperations(state, local));
    await result;
    expect(output.join("")).toBe("got [REDACTED:K] ok");
  });

  it("flushes held output when the command fails", async () => {
    const { local } = fakeLocal(["ends with s3cr3"], new Error("boom"));
    const state = stateWith({}, { K: "s3cr3t-value" });
    const { result, output } = run(createEnvOperations(state, local));
    await expect(result).rejects.toThrow("boom");
    expect(output.join("")).toBe("ends with s3cr3");
  });

  it("reads state on every call, so a reload takes effect", async () => {
    const { local, exec } = fakeLocal();
    const state = stateWith({});
    const ops = createEnvOperations(state, local);
    await run(ops, {}).result;
    state.vars = new Map([["A", "1"]]);
    await run(ops, {}).result;
    expect(exec.mock.calls[0]?.[2].env).toEqual({});
    expect(exec.mock.calls[1]?.[2].env).toEqual({ A: "1" });
  });
});
