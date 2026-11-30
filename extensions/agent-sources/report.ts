import type { ExtensionContext } from "@earendil-works/pi-coding-agent";

const PREFIX = "agent-sources";

type ReportContext = Pick<ExtensionContext, "hasUI" | "ui">;

/** Shows warnings as one notification, or writes them to stderr when there is no UI. */
export function reportWarnings(ctx: ReportContext, warnings: string[]): void {
  if (warnings.length === 0) {
    return;
  }
  if (ctx.hasUI) {
    ctx.ui.notify(`${PREFIX}:\n${warnings.map((warning) => `- ${warning}`).join("\n")}`, "warning");
    return;
  }
  for (const warning of warnings) {
    process.stderr.write(`${PREFIX}: ${warning}\n`);
  }
}
