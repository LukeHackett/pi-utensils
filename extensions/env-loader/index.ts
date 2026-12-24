import { fileURLToPath } from "node:url";
import {
  type ExtensionAPI,
  type ExtensionContext,
  isToolCallEventType,
} from "@earendil-works/pi-coding-agent";
import { userConfigPath } from "../../lib/config/index.ts";
import { bashOverrideWarning, envOperations, registerBashTool } from "./bash-tool.ts";
import { registerEnvCommand } from "./commands.ts";
import { defaultEnvPath } from "./config.ts";
import { PathGuard, searchRoots } from "./guards.ts";
import { EnvState } from "./state.ts";
import { expiryMessage, painterFor, reportWarnings } from "./ui.ts";

const SEARCH_TOOLS = new Set(["grep", "find"]);

/**
 * Injects variables from a global dotenv file (default `<agent dir>/env`) into the `bash` tool and
 * `!` commands, hides the file from the model, and redacts secret values from output.
 *
 * Best-effort protection only: it does not stop a model with a shell from exfiltrating values
 * over the network or transforming them before printing.
 */
/** The env file is hidden from the model entirely. The settings file may be read but not changed. */
function newGuard(envPath: string): PathGuard {
  return new PathGuard(envPath, [userConfigPath()]);
}

export default function envLoader(pi: ExtensionAPI): void {
  const state = new EnvState();
  let guard = newGuard(defaultEnvPath());
  registerBashTool(pi, state);

  async function load(ctx: ExtensionContext): Promise<void> {
    await state.load({ cwd: ctx.cwd, trusted: ctx.isProjectTrusted() });
    guard = newGuard(state.config.path);
  }

  pi.on("session_start", async (_event, ctx) => {
    await load(ctx);
    const expiry = expiryMessage(state, Date.now(), painterFor(ctx));
    const warnings = [...state.warnings];
    const override = bashOverrideWarning(pi, fileURLToPath(import.meta.url));
    if (override) {
      warnings.push(override);
    }
    if (expiry) {
      warnings.push(expiry);
    }
    reportWarnings(ctx, warnings);
  });

  pi.on("session_shutdown", () => {
    state.clear();
  });

  // Deny by default: the model may not read, write or search the env file, or dump the environment.
  pi.on("tool_call", (event, ctx) => {
    const block = (reason: string) => {
      if (ctx.hasUI) {
        ctx.ui.notify(`env: blocked ${event.toolName} (${reason})`, "warning");
      }
      return {
        block: true,
        reason: `Blocked by the env guard: ${reason}. Environment variables from the env file are already available to commands; do not try to read or print them.`,
      };
    };
    if (isToolCallEventType("bash", event)) {
      const reason = guard.checkCommand(event.input.command);
      return reason ? block(reason) : undefined;
    }
    const input = event.input as Record<string, unknown>;
    if (guard.protectedArgument(input, ctx.cwd) !== undefined) {
      return block("path is protected");
    }
    if (guard.protectedWriteArgument(event.toolName, input, ctx.cwd) !== undefined) {
      return block("the env-loader settings file cannot be changed by the model");
    }
    return undefined;
  });

  // Redact secret values from every tool result. Fails closed: if redaction throws, withhold the output.
  pi.on("tool_result", (event, ctx) => {
    try {
      const redactor = state.redactor;
      const searching = SEARCH_TOOLS.has(event.toolName);
      if (!redactor.active && !searching) {
        return undefined;
      }
      const searchPath = typeof event.input.path === "string" ? event.input.path : undefined;
      const roots = searchRoots(ctx.cwd, searchPath);
      let changed = false;
      const content = event.content.map((part) => {
        if (part.type !== "text") {
          return part;
        }
        let text = part.text;
        if (searching) {
          text = guard.filterSearchOutput(text, roots);
        }
        text = redactor.redact(text);
        if (text === part.text) {
          return part;
        }
        changed = true;
        return { ...part, text };
      });
      const structuredContent = redactor.redactDeep(event.structuredContent);
      const details = redactor.redactDeep(event.details);
      if (!changed && structuredContent === event.structuredContent && details === event.details) {
        return undefined;
      }
      return {
        content,
        ...(structuredContent !== undefined ? { structuredContent } : {}),
        ...(details !== undefined ? { details } : {}),
      };
    } catch {
      return {
        content: [{ type: "text" as const, text: "[output withheld: env redaction failed]" }],
        isError: true,
      };
    }
  });

  // `!` and `!!` commands: same injection and redaction as the bash tool.
  pi.on("user_bash", () => {
    if (state.vars.size === 0 && !state.redactor.active) {
      return undefined;
    }
    return { operations: envOperations(pi, state) };
  });

  registerEnvCommand(pi, { state, load });
}
