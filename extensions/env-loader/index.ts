import {
  createBashToolDefinition,
  type ExtensionAPI,
  type ExtensionContext,
  isToolCallEventType,
} from "@earendil-works/pi-coding-agent";
import { createEnvOperations } from "./bash-operations.ts";
import { defaultEnvPath } from "./config.ts";
import { filterSearchOutput, PathGuard } from "./guards.ts";
import { EnvState } from "./state.ts";
import { expiryMessage, formatList, painterFor } from "./ui.ts";

const SEARCH_TOOLS = new Set(["grep", "find"]);

/**
 * Injects variables from a global dotenv file (default `<agent dir>/env`) into the `bash` tool and
 * `!` commands, hides the file from the model, and redacts secret values from output.
 *
 * Best-effort protection only: it does not stop a model with a shell from exfiltrating values
 * over the network or transforming them before printing.
 */
export default function envLoader(pi: ExtensionAPI): void {
  const state = new EnvState();
  let guard = new PathGuard(defaultEnvPath());
  const operations = createEnvOperations(state);

  pi.registerTool(createBashToolDefinition(process.cwd(), { operations }));

  async function load(): Promise<void> {
    await state.load();
    guard = new PathGuard(state.config.path);
  }

  pi.on("session_start", async (_event, ctx) => {
    await load();
    if (!ctx.hasUI) {
      return;
    }
    const expiry = expiryMessage(state, Date.now(), painterFor(ctx));
    if (expiry) {
      ctx.ui.notify(`env: ${expiry}`, "warning");
    }
    if (state.kind !== "ok") {
      ctx.ui.notify(`env: ${state.warnings[state.warnings.length - 1] ?? "not loaded"}`, "warning");
    }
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
    const argument = guard.protectedArgument(event.input as Record<string, unknown>, ctx.cwd);
    return argument !== undefined ? block("path is protected") : undefined;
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
      const prefixes = searching ? guard.outputPrefixes(ctx.cwd, searchPath) : [];
      let changed = false;
      const content = event.content.map((part) => {
        if (part.type !== "text") {
          return part;
        }
        let text = part.text;
        if (searching) {
          text = filterSearchOutput(text, prefixes);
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
    return { operations };
  });

  pi.registerCommand("env", {
    description: "Manage env-loader: /env list, /env reload",
    getArgumentCompletions: (prefix: string) => {
      const items = ["list", "reload"]
        .filter((name) => name.startsWith(prefix))
        .map((name) => ({ value: name, label: name }));
      return items.length > 0 ? items : null;
    },
    handler: async (args, ctx: ExtensionContext) => {
      const sub = (args ?? "").trim().split(/\s+/)[0] || "list";
      if (sub !== "list" && sub !== "reload") {
        ctx.ui.notify("Usage: /env list | /env reload", "warning");
        return;
      }
      if (sub === "reload") {
        await load();
      }
      ctx.ui.notify(
        formatList(state, Date.now(), painterFor(ctx)),
        state.kind === "ok" ? "info" : "warning",
      );
    },
  });
}
