import { realpathSync } from "node:fs";
import { sep } from "node:path";
import {
  type BashOperations,
  createBashToolDefinition,
  createLocalBashOperations,
  type ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import { createEnvOperations } from "./bash-operations.ts";
import type { EnvState } from "./state.ts";

function realpathSafe(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** True when `sourcePath`, as reported by Pi for a tool, is `ownPath`, this extension's entry file. */
export function isOwnSource(sourcePath: string, ownPath: string): boolean {
  const theirs = realpathSafe(sourcePath);
  const mine = realpathSafe(ownPath);
  return theirs === mine || mine.startsWith(theirs + sep);
}

/**
 * Warns when another extension has replaced the `bash` tool after this one, because the model's
 * commands then run without the env file's variables. Pi keeps only the last registration of a
 * tool name and does not report the one it dropped, so the opposite case cannot be seen.
 */
export function bashOverrideWarning(
  pi: Pick<ExtensionAPI, "getAllTools">,
  ownPath: string,
): string | undefined {
  const bash = pi.getAllTools().find((tool) => tool.name === "bash");
  if (!bash || isOwnSource(bash.sourceInfo.path, ownPath)) {
    return undefined;
  }
  return `the bash tool is provided by ${bash.sourceInfo.path}, which replaced env-loader's, so commands run by the model get no variables from the env file`;
}

/** Wraps Pi's local shell backend, honouring the `shellPath` setting. */
export function envOperations(
  pi: Pick<ExtensionAPI, "getSettings">,
  state: EnvState,
): BashOperations {
  const { shellPath } = pi.getSettings();
  return createEnvOperations(state, createLocalBashOperations({ shellPath }));
}

/**
 * Replaces Pi's `bash` tool with one that injects the env file's variables and redacts output.
 * Pi builds its own bash tool from the `shellCommandPrefix` and `shellPath` settings, so the
 * replacement reads the same settings, at call time, and runs in the session's directory.
 */
export function registerBashTool(pi: ExtensionAPI, state: EnvState): void {
  const base = createBashToolDefinition(process.cwd());
  pi.registerTool({
    ...base,
    execute: (toolCallId, params, signal, onUpdate, ctx) => {
      const settings = pi.getSettings();
      const tool = createBashToolDefinition(ctx.cwd, {
        operations: envOperations(pi, state),
        commandPrefix: settings.shellCommandPrefix,
        shellPath: settings.shellPath,
      });
      return tool.execute(toolCallId, params, signal, onUpdate, ctx);
    },
  });
}
