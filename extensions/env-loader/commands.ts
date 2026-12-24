import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { validateKeyName } from "./dotenv.ts";
import { deleteVar, hasKey, listKeys, setVar } from "./dotenv-edit.ts";
import { readEnvFile, writeEnvFile } from "./env-file.ts";
import type { EnvState } from "./state.ts";
import { formatList, painterFor } from "./ui.ts";

const USAGE = "Usage: /env list | reload | set [NAME] | delete [NAME]";
const SUBCOMMANDS = ["list", "reload", "set", "delete"];

export interface EnvCommandDeps {
  state: EnvState;
  /** Re-reads the config and env file and refreshes everything that depends on them. */
  load: (ctx: ExtensionContext) => Promise<void>;
}

/**
 * Names are echoed back in messages only when they look like a variable name. Anything else may be
 * a value typed by mistake (`/env set TOKEN=abc`), and values must never be shown.
 */
function shown(name: string): string {
  return /^[A-Za-z0-9_]{1,64}$/.test(name) ? `"${name}"` : "that name";
}

function describeMode(state: EnvState, key: string): string {
  const mode = state.entries.find((entry) => entry.key === key)?.mode;
  if (mode === "redacted") {
    return "redacted";
  }
  return mode === "short" ? "exposed, value too short to redact" : "exposed";
}

/** Only the error code is shown: messages from the OS can include paths but never values. */
function writeFailure(path: string, error: unknown): string {
  const code = (error as NodeJS.ErrnoException).code ?? "error";
  return `env: could not update ${path} (${code})`;
}

async function setVariable(
  nameArgument: string | undefined,
  ctx: ExtensionContext,
  { state, load }: EnvCommandDeps,
): Promise<void> {
  const name = (
    nameArgument ?? (await ctx.ui.input("Set env variable: name", "e.g. API_TOKEN"))
  )?.trim();
  if (!name) {
    return;
  }
  const invalid = validateKeyName(name);
  if (invalid) {
    const hint = name.includes("=")
      ? ". Give the name only: the value is typed into the prompt, never on the command line"
      : "";
    ctx.ui.notify(`env: cannot set ${shown(name)}: ${invalid}${hint}`, "warning");
    return;
  }
  const value = await ctx.ui.input(`Value for ${name}`, "value (shown as you type)");
  if (value === undefined) {
    return;
  }
  if (value === "" && !(await ctx.ui.confirm("Empty value", `Set ${name} to an empty value?`))) {
    return;
  }
  const path = state.config.path;
  try {
    const existing = (await readEnvFile(path)) ?? "";
    if (
      hasKey(existing, name) &&
      !(await ctx.ui.confirm(
        `Replace ${name}?`,
        `${name} is already set in ${path}. Replace its value?`,
      ))
    ) {
      return;
    }
    // Read again so edits made while the dialogues were open are not overwritten.
    const fresh = (await readEnvFile(path)) ?? "";
    const result = setVar(fresh, name, value);
    await writeEnvFile(path, result.text);
    await load(ctx);
    ctx.ui.notify(
      `env: ${result.replaced ? "replaced" : "added"} ${name} (${describeMode(state, name)})`,
      "info",
    );
  } catch (error) {
    ctx.ui.notify(writeFailure(path, error), "warning");
  }
}

async function deleteVariable(
  nameArgument: string | undefined,
  ctx: ExtensionContext,
  { state, load }: EnvCommandDeps,
): Promise<void> {
  const path = state.config.path;
  try {
    const existing = await readEnvFile(path);
    if (existing === undefined) {
      ctx.ui.notify(`env: no env file at ${path}`, "warning");
      return;
    }
    const keys = listKeys(existing);
    if (keys.length === 0) {
      ctx.ui.notify("env: no variables to delete", "warning");
      return;
    }
    let name = nameArgument;
    if (name !== undefined && !keys.includes(name)) {
      ctx.ui.notify(`env: ${shown(name)} is not defined in ${path}`, "warning");
      return;
    }
    name ??= await ctx.ui.select("Delete which variable?", keys);
    if (!name) {
      return;
    }
    if (!(await ctx.ui.confirm(`Delete ${name}?`, `This removes it from ${path}.`))) {
      return;
    }
    // Read again so edits made while the dialogues were open are not overwritten.
    const fresh = (await readEnvFile(path)) ?? "";
    const result = deleteVar(fresh, name);
    if (result.removed === 0) {
      ctx.ui.notify(`env: ${name} is no longer in ${path}`, "warning");
      return;
    }
    await writeEnvFile(path, result.text);
    await load(ctx);
    ctx.ui.notify(`env: deleted ${name}`, "info");
  } catch (error) {
    ctx.ui.notify(writeFailure(path, error), "warning");
  }
}

export function registerEnvCommand(pi: ExtensionAPI, deps: EnvCommandDeps): void {
  const { state, load } = deps;
  pi.registerCommand("env", {
    description: "Manage env-loader: /env list, reload, set, delete",
    getArgumentCompletions: (prefix: string) => {
      const items = SUBCOMMANDS.filter((name) => name.startsWith(prefix)).map((name) => ({
        value: name,
        label: name,
      }));
      return items.length > 0 ? items : null;
    },
    handler: async (args, ctx: ExtensionContext) => {
      const [sub = "list", ...rest] = (args ?? "").trim().split(/\s+/).filter(Boolean);
      if (!SUBCOMMANDS.includes(sub)) {
        ctx.ui.notify(USAGE, "warning");
        return;
      }
      if (sub === "list" || sub === "reload") {
        if (sub === "reload") {
          await load(ctx);
        }
        ctx.ui.notify(
          formatList(state, Date.now(), painterFor(ctx)),
          state.kind === "ok" ? "info" : "warning",
        );
        return;
      }
      if (rest.length > 1) {
        ctx.ui.notify(
          `env: /env ${sub} takes at most a name. Values are typed into the prompt, never on the command line.`,
          "warning",
        );
        return;
      }
      if (!ctx.hasUI) {
        ctx.ui.notify(`env: /env ${sub} needs an interactive UI`, "warning");
        return;
      }
      await (sub === "set" ? setVariable : deleteVariable)(rest[0], ctx, deps);
    },
  });
}
