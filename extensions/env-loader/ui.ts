import { homedir } from "node:os";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { EnvState } from "./state.ts";

function tilde(path: string): string {
  const home = homedir();
  return path.startsWith(home) ? `~${path.slice(home.length)}` : path;
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "in 2d 3h 15m" or "1h 5m ago"; whole minutes, leading zero units dropped. */
export function formatRelative(ms: number, now: number): string {
  const diff = ms - now;
  const totalMinutes = Math.floor(Math.abs(diff) / 60_000);
  if (totalMinutes < 1) {
    return diff < 0 ? "just now" : "in under a minute";
  }
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const text = [days > 0 ? `${days}d` : "", days > 0 || hours > 0 ? `${hours}h` : "", `${minutes}m`]
    .filter(Boolean)
    .join(" ");
  return diff < 0 ? `${text} ago` : `in ${text}`;
}

/** Applies a theme colour to text. The identity default is used when there is no UI. */
export type Paint = (color: "error" | "warning", text: string) => string;

const plain: Paint = (_color, text) => text;

export function painterFor(ctx: ExtensionContext): Paint {
  return ctx.hasUI ? (color, text) => ctx.ui.theme.fg(color, text) : plain;
}

/** "expired <date> (3d 2h ago)" in red, or "expires <date> (in 2d 3h 15m)" in yellow. */
function expiryText(expiresAt: number, now: number, paint: Paint): string {
  const expired = expiresAt <= now;
  const text = `${expired ? "expired" : "expires"} ${formatDate(expiresAt)} (${formatRelative(expiresAt, now)})`;
  return paint(expired ? "error" : "warning", text);
}

/** Notification text for expired or soon-to-expire JWT values, or undefined when all are fine. */
export function expiryMessage(
  state: EnvState,
  now = Date.now(),
  paint: Paint = plain,
): string | undefined {
  const warnings = state.expiryWarnings(now);
  if (warnings.length === 0) {
    return undefined;
  }
  return warnings.map((w) => `${w.key} ${expiryText(w.expiresAt, now, paint)}`).join("; ");
}

/** Key names and flags only; values are never printed. */
export function formatList(state: EnvState, now = Date.now(), paint: Paint = plain): string {
  let header = `Env file: ${tilde(state.config.path)}`;
  if (state.loadedAt) {
    header += ` (loaded ${state.loadedAt.toLocaleTimeString()})`;
  }
  const lines = [header];
  if (state.kind !== "ok") {
    lines.push("Nothing is injected.");
  } else if (state.entries.length === 0) {
    lines.push("No variables defined.");
  } else {
    const width = Math.max(...state.entries.map((entry) => entry.key.length));
    lines.push(`${state.entries.length} variable${state.entries.length === 1 ? "" : "s"}:`);
    for (const entry of state.entries) {
      const mode = entry.mode === "short" ? "exposed (value too short to redact)" : entry.mode;
      let line = `  ${entry.key.padEnd(width)}  ${mode}`;
      if (entry.expiresAt !== undefined) {
        line += `  ${expiryText(entry.expiresAt, now, paint)}`;
      }
      lines.push(line);
    }
  }
  if (state.warnings.length > 0) {
    lines.push("Warnings:");
    for (const warning of state.warnings) {
      lines.push(`  - ${warning}`);
    }
  }
  return lines.join("\n");
}

/** Shows warnings as one notification, or writes them to stderr when there is no UI. */
export function reportWarnings(
  ctx: Pick<ExtensionContext, "hasUI" | "ui">,
  warnings: string[],
): void {
  if (warnings.length === 0) {
    return;
  }
  if (ctx.hasUI) {
    ctx.ui.notify(`env:\n${warnings.map((warning) => `- ${warning}`).join("\n")}`, "warning");
    return;
  }
  for (const warning of warnings) {
    process.stderr.write(`env: ${warning}\n`);
  }
}
