import { mkdir, symlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { useTempDirs } from "../../test/support/fixtures.ts";
import { PathGuard, searchRoots } from "./guards.ts";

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
    "export",
    "ls; export | sort",
    "declare -p",
    "typeset -p",
    "compgen -v",
    "env -0",
    "env -u HOME",
    "bash -c env",
    "bash -c 'env'",
    'sh -c "ls; env"',
    "sudo env",
    "node -p 'process.env'",
    "jq -n env",
    "jq -n '$ENV'",
    "ruby -e 'p ENV'",
    "ruby -e 'puts ENV.inspect'",
    "cat /proc/thread-self/environ",
    "cat /proc/$BASHPID/environ",
    "cat /proc/self/task/1/environ",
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
    'grep "set" file.txt',
    "grep 'export' README.md",
    'echo "env"',
    "jq .env config.json",
    "env -i make",
    "env -u HOME make",
    "git config --get core.editor",
  ])("allows ordinary use of the environment: %s", (command) => {
    expect(guard.checkCommand(command)).toBeUndefined();
  });
});

describe("settings file protection", () => {
  const agent = join(homedir(), ".pi-guard-test", "agent");
  const settings = join(agent, "pi-utensils.json");
  const guard = new PathGuard(join(agent, "env"), [settings]);

  it.each(["write", "edit"])("blocks the %s tool, whatever the spelling", (tool) => {
    for (const path of [
      settings,
      "~/.pi-guard-test/agent/pi-utensils.json",
      "@~/.pi-guard-test/agent/PI-UTENSILS.JSON",
      "./pi-utensils.json",
      "sub/../pi-utensils.json",
    ]) {
      expect(guard.protectedWriteArgument(tool, { path }, agent)).toBe(path);
    }
  });

  it("lets the model read the settings file, and use other tools and files", () => {
    expect(guard.protectedWriteArgument("read", { path: settings }, agent)).toBeUndefined();
    expect(guard.protectedWriteArgument("grep", { path: settings }, agent)).toBeUndefined();
    expect(guard.protectedWriteArgument("write", { path: "notes.md" }, agent)).toBeUndefined();
    expect(
      guard.protectedWriteArgument("write", { path: "pi-utensils.json" }, "/repo"),
    ).toBeUndefined();
    expect(guard.protectedWriteArgument("write", { content: settings }, agent)).toBeUndefined();
  });

  it("does not treat siblings of the settings file as protected", () => {
    expect(
      guard.protectedWriteArgument("write", { path: "pi-utensils.json.bak" }, agent),
    ).toBeUndefined();
  });

  it.each([
    `sed -i s/a/b/ ${settings}`,
    "sed -i '' s/a/b/ ~/.pi-guard-test/agent/pi-utensils.json",
    "perl -pi -e s/a/b/ ~/.pi-guard-test/agent/pi-utensils.json",
    "echo '{}' > ~/.pi-guard-test/agent/pi-utensils.json",
    "echo '{}' >> $HOME/.pi-guard-test/agent/pi-utensils.json",
    "echo '{}'>\"~/.pi-guard-test/agent/pi-utensils.json\"",
    "cat x | tee ~/.pi-guard-test/agent/pi-utensils.json",
    "mv /tmp/x ~/.pi-guard-test/agent/pi-utensils.json",
    "rm ~/.pi-guard-test/agent/pi-utensils.json",
    "cd ~/.pi-guard-test/agent && echo '{}' > pi-utensils.json",
    "cd ~/.pi-guard-test/agent && rm ./pi-utensils.json",
  ])("blocks a command that changes the settings file: %s", (command) => {
    expect(guard.checkCommand(command)).toContain("settings file");
  });

  it.each([
    `cat ${settings}`,
    "jq . ~/.pi-guard-test/agent/pi-utensils.json",
    "jq .envLoader ~/.pi-guard-test/agent/pi-utensils.json 2>&1",
    "cat ~/.pi-guard-test/agent/pi-utensils.json > /tmp/copy.json",
    "cat ~/.pi-guard-test/agent/pi-utensils.json 2>/dev/null",
    "grep envLoader ~/.pi-guard-test/agent/pi-utensils.json",
    "cd ~/.pi-guard-test/agent && cat pi-utensils.json",
    "sed -i s/a/b/ .pi/pi-utensils.json",
    "echo '{}' > .pi/pi-utensils.json",
    "rm ~/.pi-guard-test/agent/other.json",
  ])("allows reading it, and changing other files: %s", (command) => {
    expect(guard.checkCommand(command)).toBeUndefined();
  });

  it("still hides the env file entirely", () => {
    expect(guard.protectedArgument({ path: join(agent, "env") }, agent)).toBeDefined();
    expect(guard.protectedArgument({ path: settings }, agent)).toBeUndefined();
  });
});

describe("search output filtering", () => {
  async function layout() {
    const dir = await makeTempDir();
    const agent = join(dir, "agent");
    await mkdir(join(agent, "sub"), { recursive: true });
    await writeFile(join(agent, "env"), "A=1\n");
    await symlink(agent, join(dir, "link"));
    return { dir, agent, guard: new PathGuard(join(agent, "env")) };
  }

  it("drops match and context lines from the protected file", async () => {
    const { agent, guard } = await layout();
    const text = ["env:1: A=1", "env-2- B=2", `${agent}/env:3: C=3`, "other:1: ok"].join("\n");
    expect(guard.filterSearchOutput(text, searchRoots("/elsewhere", agent))).toBe("other:1: ok");
  });

  it("drops bare path lines from find", async () => {
    const { agent, guard } = await layout();
    const roots = searchRoots("/elsewhere", agent);
    expect(guard.filterSearchOutput("env\n./env\nsub/../env\nother", roots)).toBe("other");
  });

  it("recognises the file when the folder was searched through a symlink", async () => {
    const { dir, guard } = await layout();
    const roots = searchRoots("/elsewhere", join(dir, "link"));
    expect(guard.filterSearchOutput("env:1: A=1\nother:1: x", roots)).toBe("other:1: x");
  });

  it("recognises the file when the folder was searched with different letter case", async () => {
    const { agent, guard } = await layout();
    const roots = searchRoots("/elsewhere", agent.toUpperCase());
    expect(guard.filterSearchOutput("env:1: A=1\nother:1: x", roots)).toBe("other:1: x");
  });

  it("resolves paths against the working directory, and against a searched file's folder", async () => {
    const { agent, guard } = await layout();
    expect(guard.filterSearchOutput("env:1: A=1", searchRoots(agent))).toBe("");
    expect(
      guard.filterSearchOutput("env:1: A=1", searchRoots("/elsewhere", join(agent, "env"))),
    ).toBe("");
  });

  it("keeps lines from other files, including ones that merely mention the file", async () => {
    const { agent, guard } = await layout();
    const text = ["environment:1: x", "other.txt:2: env:3: y", "notes-1-env", "sub/env:4: z"].join(
      "\n",
    );
    expect(guard.filterSearchOutput(text, searchRoots("/elsewhere", agent))).toBe(text);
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
