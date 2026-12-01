export interface PromptSource {
  /** Folder, relative to the launch directory, that holds the prompt files. */
  dir: string;
  /** File-name suffix a prompt file must have to be loaded, for example `.prompt.md`. */
  suffix: string;
}

export interface Provider {
  /** Used in config and as the `[tag]` shown in descriptions. */
  id: string;
  /** Folder, relative to the launch directory, holding `<name>/SKILL.md` skill folders. */
  skillsDir: string;
  prompts: PromptSource;
}

/** Definitions of the tools whose agentic files can be loaded. */
export const PROVIDERS = {
  github: {
    id: "github",
    skillsDir: ".github/skills",
    prompts: { dir: ".github/prompts", suffix: ".prompt.md" },
  },
  opencode: {
    id: "opencode",
    skillsDir: ".opencode/skills",
    prompts: { dir: ".opencode/commands", suffix: ".md" },
  },
  devin: {
    id: "devin",
    skillsDir: ".devin/skills",
    prompts: { dir: ".devin/workflows", suffix: ".md" },
  },
} as const satisfies Record<string, Provider>;

export type ProviderId = keyof typeof PROVIDERS;

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

export function isProviderId(value: string): value is ProviderId {
  return Object.hasOwn(PROVIDERS, value);
}
