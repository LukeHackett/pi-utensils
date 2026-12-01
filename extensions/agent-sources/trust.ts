import { stat } from "node:fs/promises";
import { join } from "node:path";
import { projectConfigPath, userConfigPath } from "../../lib/config/index.ts";
import { CONFIG_KEY } from "./config.ts";
import { PROVIDERS, type ProviderId } from "./providers.ts";

/**
 * Whether there is something in `cwd` that this extension would have loaded had the project been
 * trusted: the project's own config file, or a folder belonging to a provider the user enabled.
 * Only existence is checked, so no untrusted content is read.
 */
export async function hasSkippedContent(
  cwd: string,
  userProviders: ProviderId[],
): Promise<boolean> {
  const candidates = [
    { path: projectConfigPath(cwd), kind: "file" as const },
    ...userProviders.flatMap((id) => [
      { path: join(cwd, PROVIDERS[id].skillsDir), kind: "directory" as const },
      { path: join(cwd, PROVIDERS[id].prompts.dir), kind: "directory" as const },
    ]),
  ];
  const results = await Promise.all(candidates.map(({ path, kind }) => exists(path, kind)));
  return results.some(Boolean);
}

export function untrustedMessage(): string {
  return `Skipped skills and prompts from other tools' folders because this project is not trusted. Run /trust to allow it, or set "${CONFIG_KEY}.skipTrust" to true in ${userConfigPath()}.`;
}

async function exists(path: string, kind: "file" | "directory"): Promise<boolean> {
  try {
    const info = await stat(path);
    return kind === "file" ? info.isFile() : info.isDirectory();
  } catch {
    return false;
  }
}
