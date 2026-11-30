import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { loadProjectLayer, loadUserLayer, mergeLayers } from "./config.ts";
import { reportWarnings } from "./report.ts";
import { type StageResult, StagingFolderError, stageSources } from "./stage.ts";
import { hasSkippedContent, untrustedMessage } from "./trust.ts";

/**
 * Loads skills and prompts from the folders other agentic tools use in the current repository
 * (for example `.github/skills`) and exposes them to Pi, tagged with their source.
 */
export default function agentSources(pi: ExtensionAPI): void {
  pi.on("resources_discover", async (event, ctx) => {
    const user = await loadUserLayer();
    const warnings = [...user.warnings];

    // Repository content can instruct the model, so it is only used for projects the user trusts.
    // The project config is read after this check because it is repository content too.
    if (user.layer.skipTrust !== true && !ctx.isProjectTrusted()) {
      if (await hasSkippedContent(event.cwd, user.layer.providers ?? [])) {
        warnings.push(untrustedMessage());
      }
      reportWarnings(ctx, warnings);
      return { skillPaths: [], promptPaths: [] };
    }

    const project = await loadProjectLayer(event.cwd);
    warnings.push(...project.warnings);
    const config = mergeLayers(user.layer, project.layer);

    let staged: StageResult = { skillPaths: [], promptPaths: [], warnings: [] };
    try {
      staged = await stageSources({ cwd: event.cwd, providers: config.providers });
    } catch (error) {
      if (!(error instanceof StagingFolderError)) throw error;
      warnings.push(error.message);
    }
    warnings.push(...staged.warnings);

    reportWarnings(ctx, warnings);
    return { skillPaths: staged.skillPaths, promptPaths: staged.promptPaths };
  });
}
