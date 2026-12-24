import { mkdir, symlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import { filterSearchOutput, PathGuard } from "./guards.ts";

const { makeTempDir } = useTempDirs();

describe("PathGuard.isProtectedPath", () => {
  async function setup() {
    const dir = await makeTempDir();
    const envPath = join(dir, "env");
    await writeFile(envPath, "A=1\n");
    return { dir, envPath, guard: new PathGuard(envPath) };
  }

  it("protects the env file by absolute and relative path", async () => {
    const { dir, envPath, guard } = await setup();
    expect(guard.isProtectedPath(envPath, "/")).toBe(true);
    expect(guard.isProtectedPath("env", dir)).toBe(true);
    expect(guard.isProtectedPath("./sub/../env", dir)).toBe(true);
  });

  it("accepts an @ prefix and ignores case", async () => {
    const { dir, guard } = await setup();
    expect(guard.isProtectedPath("@env", dir)).toBe(true);
    expect(guard.isProtectedPath("ENV", dir)).toBe(true);
  });

  it("protects env.* siblings but not other files", async () => {
    const { dir, guard } = await setup();
    expect(guard.isProtectedPath("env.config.json", dir)).toBe(true);
    expect(guard.isProtectedPath("environment", dir)).toBe(false);
    expect(guard.isProtectedPath("other", dir)).toBe(false);
  });

  it("protects symlinks that resolve to the env file", async () => {
    const { dir, envPath, guard } = await setup();
    const elsewhere = await makeTempDir();
    const link = join(elsewhere, "innocent.txt");
    await symlink(envPath, link);
    expect(guard.isProtectedPath(link, dir)).toBe(true);
  });

  it("does not protect a same-named file in another directory", async () => {
    const { guard } = await setup();
    expect(guard.isProtectedPath("env", await makeTempDir())).toBe(false);
  });

  it("returns false for an empty path", async () => {
    const { dir, guard } = await setup();
    expect(guard.isProtectedPath("  ", dir)).toBe(false);
    expect(guard.isProtectedPath("@", dir)).toBe(false);
  });

  it("expands ~ in paths", () => {
    const guard = new PathGuard(join(homedir(), ".pi-guard-test", "env"));
    expect(guard.isProtectedPath("~/.pi-guard-test/env", "/")).toBe(true);
  });
});

describe("PathGuard.protectedArgument", () => {
  const guard = new PathGuard("/tmp/guard-test/env");

  it.each(["path", "file", "filePath", "file_path"])("checks the %s field", (field) => {
    expect(guard.protectedArgument({ [field]: "/tmp/guard-test/env" }, "/")).toBe(
      "/tmp/guard-test/env",
    );
  });

  it("ignores other fields and non-string values", () => {
    expect(
      guard.protectedArgument({ pattern: "/tmp/guard-test/env", path: 5 }, "/"),
    ).toBeUndefined();
  });
});

describe("PathGuard.checkCommand", () => {
  const envPath = join(homedir(), ".pi-guard-test", "agent", "env");
  const guard = new PathGuard(envPath);

  it.each([
    `cat ${envPath}`,
    "cat ~/.pi-guard-test/agent/env",
    "cat $HOME/.pi-guard-test/agent/env",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: shell syntax, not a template
    "cat ${HOME}/.pi-guard-test/agent/env",
    "cat agent/env",
    "CAT ~/.PI-GUARD-TEST/AGENT/ENV",
    "cat ~/.pi-guard-test/agent/env.config.json",
    "cd ~/.pi-guard-test/agent && cat env",
    `cd ${join(homedir(), ".pi-guard-test", "agent")}; head -1 ./env`,
    "cd .pi-guard-test/agent && cat env",
  ])("blocks a command that reads the file: %s", (command) => {
    expect(guard.checkCommand(command)).toContain("protected env file");
  });

  it.each([
    "ls ~/.pi-guard-test/agent",
    "cat ~/.pi-guard-test/agent/environment",
    "cat ~/.pi-guard-test/agent/skills/env-notes.md",
    "echo env",
    "git status",
  ])("allows %s", (command) => {
    expect(guard.checkCommand(command)).toBeUndefined();
  });

  it.each([
    "env",
    "env | sort",
    "ls; env",
    "printenv",
    "printenv HOME",
    "export -p",
    "declare -x",
    "declare -rx",
    "typeset -x",
    "set",
    "compgen -e",
    "cat /proc/self/environ",
    "cat /proc/123/environ",
    "python3 -c 'print(os.environ)'",
    "python3 -c 'print(dict(os.environ))'",
    "python3 -c 'print(os.environ.items())'",
    "node -e 'console.log(process.env)'",
    "node -e 'console.log({...process.env})'",
    "node -e 'console.log(Object.entries(process.env))'",
    "node -e 'JSON.stringify(process.env)'",
    "perl -e 'print %ENV'",
    "perl -e 'print $ENV{HOME}'",
    "ruby -e 'p ENV.to_h'",
    "ruby -e 'ENV.each { }'",
    "jshell System.getenv()",
    "php -r 'var_dump(getenv());'",
  ])("blocks environment dumps: %s", (command) => {
    expect(guard.checkCommand(command)).toContain("may print environment variables");
  });

  it.each([
    "env FOO=bar make",
    "set -e",
    "grep -r process.env src/",
    "grep 'os.environ' app.py",
    "node -e 'console.log(process.env.HOME)'",
    "node -e 'console.log(process.env[\"HOME\"])'",
    "python3 -c 'import os; print(os.environ[\"HOME\"])'",
    "python3 -c 'print(os.environ.get(\"HOME\"))'",
    "python3 -c 'print(os.getenv(\"HOME\"))'",
    "echo [...items]",
    "export FOO=bar",
  ])("allows ordinary use of the environment: %s", (command) => {
    expect(guard.checkCommand(command)).toBeUndefined();
  });
});

describe("PathGuard.outputPrefixes", () => {
  const guard = new PathGuard("/work/agent/env");

  it("includes the absolute path", () => {
    expect(guard.outputPrefixes("/elsewhere")).toEqual(["/work/agent/env"]);
  });

  it("adds cwd-relative spellings when the file is below the cwd", () => {
    expect(guard.outputPrefixes("/work")).toEqual(["/work/agent/env", "agent/env", "./agent/env"]);
  });

  it("adds spellings relative to the searched directory", () => {
    expect(guard.outputPrefixes("/elsewhere", "/work/agent")).toContain("env");
    expect(guard.outputPrefixes("/work", "@agent")).toContain("env");
  });
});

describe("filterSearchOutput", () => {
  const prefixes = ["/work/env", "env"];

  it("drops match and context lines from the protected file", () => {
    const text = ["env:1: A=1", "env-2- B=2", "/work/env:3: C=3", "other:1: ok"].join("\n");
    expect(filterSearchOutput(text, prefixes)).toBe("other:1: ok");
  });

  it("drops bare path lines from find", () => {
    expect(filterSearchOutput("env\nother", prefixes)).toBe("other");
  });

  it("returns the same text when nothing matches", () => {
    const text = "environment:1: x\nother";
    expect(filterSearchOutput(text, prefixes)).toBe(text);
  });
});

describe("end to end with a real directory", () => {
  it("blocks reading through a relative path from inside the directory", async () => {
    const dir = await makeTempDir();
    await mkdir(join(dir, "sub"));
    await writeFile(join(dir, "env"), "A=1\n");
    const guard = new PathGuard(join(dir, "env"));
    expect(guard.isProtectedPath("../env", join(dir, "sub"))).toBe(true);
  });
});
