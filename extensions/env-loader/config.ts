import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import {
  isRecord,
  projectConfigPath,
  readConfigFile,
  userConfigPath,
} from "../../lib/config/index.ts";

/** Key that holds this extension's settings in `pi-utensils.json`. */
export const CONFIG_KEY = "envLoader";

export interface EnvConfig {
  /** Absolute path of the dotenv file. */
  path: string;
  /** Keys always redacted, regardless of name or length. */
  redact: string[];
  /** Keys never redacted, regardless of name. */
  expose: string[];
  /** Values of keys picked by name or JWT shape are not redacted when shorter than this. */
  minRedactLength: number;
  /** Warn when a JWT expires within this many days. */
  expiryWarnDays: number;
}

export function defaultEnvPath(): string {
  return join(getAgentDir(), "env");
}

export function defaultConfig(): EnvConfig {
  return {
    path: defaultEnvPath(),
    redact: [],
    expose: [],
    minRedactLength: 6,
    expiryWarnDays: 3,
  };
}

export function expandHome(path: string): string {
  if (path === "~") {
    return homedir();
  }
  return path.startsWith("~/") ? join(homedir(), path.slice(2)) : path;
}

function stringList(value: unknown): string[] | undefined {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
    ? (value as string[])
    : undefined;
}

type Settings = Partial<EnvConfig>;

/** Validates the `envLoader` value into the settings it sets. Bad entries are dropped with a warning. */
function parseSettings(
  raw: unknown,
  configPath: string,
): { settings: Settings; warnings: string[] } {
  const settings: Settings = {};
  const warnings: string[] = [];
  if (raw === undefined) {
    return { settings, warnings };
  }
  if (!isRecord(raw)) {
    warnings.push(`Ignoring "${CONFIG_KEY}" in ${configPath}: expected an object`);
    return { settings, warnings };
  }
  if (raw.path !== undefined) {
    if (typeof raw.path === "string" && raw.path.trim()) {
      settings.path = resolve(getAgentDir(), expandHome(raw.path.trim()));
    } else {
      warnings.push(`Ignoring "${CONFIG_KEY}.path" in ${configPath}: expected a non-empty string`);
    }
  }
  for (const field of ["redact", "expose"] as const) {
    if (raw[field] === undefined) {
      continue;
    }
    const list = stringList(raw[field]);
    if (list) {
      settings[field] = list;
    } else {
      warnings.push(`Ignoring "${CONFIG_KEY}.${field}" in ${configPath}: expected a list of names`);
    }
  }
  for (const field of ["minRedactLength", "expiryWarnDays"] as const) {
    const value = raw[field];
    if (value === undefined) {
      continue;
    }
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      settings[field] = value;
    } else {
      warnings.push(
        `Ignoring "${CONFIG_KEY}.${field}" in ${configPath}: expected a non-negative number`,
      );
    }
  }
  return { settings, warnings };
}

/** Validates the `envLoader` value of the user config. Bad entries are dropped with a warning. */
export function parseConfig(
  raw: unknown,
  configPath: string,
): { config: EnvConfig; warnings: string[] } {
  const { settings, warnings } = parseSettings(raw, configPath);
  return { config: { ...defaultConfig(), ...settings }, warnings };
}

/** Settings a project may apply. They can only make redaction stricter or change a warning period. */
export type ProjectSettings = Pick<EnvConfig, "redact" | "minRedactLength" | "expiryWarnDays">;

const USER_ONLY: Record<string, string> = {
  path: "a repository must not be able to move the env file",
  expose: "a repository must not be able to switch off redaction",
};

/** Validates the `envLoader` value of a project config, dropping what a repository may not set. */
export function parseProjectConfig(
  raw: unknown,
  configPath: string,
): { settings: Partial<ProjectSettings>; warnings: string[] } {
  const parsed = parseSettings(raw, configPath);
  const warnings = [...parsed.warnings];
  for (const [field, reason] of Object.entries(USER_ONLY)) {
    if (field in parsed.settings) {
      warnings.push(
        `Ignoring "${CONFIG_KEY}.${field}" in ${configPath}: it only applies in your user config (${userConfigPath()}), because ${reason}`,
      );
    }
  }
  const { redact, minRedactLength, expiryWarnDays } = parsed.settings;
  const settings: Partial<ProjectSettings> = {};
  if (redact !== undefined) {
    settings.redact = redact;
  }
  if (minRedactLength !== undefined) {
    settings.minRedactLength = minRedactLength;
  }
  if (expiryWarnDays !== undefined) {
    settings.expiryWarnDays = expiryWarnDays;
  }
  return { settings, warnings };
}

/**
 * Applies project settings on top of the user config. `redact` is added to the user's list and
 * `minRedactLength` can only go down, so a project never weakens redaction.
 */
export function applyProjectSettings(
  config: EnvConfig,
  settings: Partial<ProjectSettings>,
  configPath: string,
): { config: EnvConfig; warnings: string[] } {
  const warnings: string[] = [];
  const merged = { ...config };
  if (settings.redact) {
    merged.redact = [...new Set([...config.redact, ...settings.redact])];
  }
  if (settings.minRedactLength !== undefined) {
    if (settings.minRedactLength > config.minRedactLength) {
      warnings.push(
        `Ignoring "${CONFIG_KEY}.minRedactLength" in ${configPath}: a project can only lower it (your limit is ${config.minRedactLength})`,
      );
    } else {
      merged.minRedactLength = settings.minRedactLength;
    }
  }
  if (settings.expiryWarnDays !== undefined) {
    merged.expiryWarnDays = settings.expiryWarnDays;
  }
  return { config: merged, warnings };
}

/** The project whose config may be read. Project config is repository content, so it needs trust. */
export interface ProjectScope {
  cwd: string;
  trusted: boolean;
}

/**
 * Reads the user config and, for a trusted project, the project config on top of it. For an
 * untrusted project the file is not applied, and a warning says so when it has settings for us.
 */
export async function loadConfig(
  project?: ProjectScope,
): Promise<{ config: EnvConfig; warnings: string[] }> {
  const userFile = await readConfigFile(userConfigPath());
  const user = parseConfig(userFile.sections[CONFIG_KEY], userFile.path);
  const warnings = [...userFile.warnings, ...user.warnings];
  if (!project) {
    return { config: user.config, warnings };
  }
  const projectFile = await readConfigFile(projectConfigPath(project.cwd));
  if (!project.trusted) {
    if (projectFile.sections[CONFIG_KEY] !== undefined) {
      warnings.push(
        `Ignoring "${CONFIG_KEY}" in ${projectFile.path} because this project is not trusted. Run /trust and restart Pi to apply it`,
      );
    }
    return { config: user.config, warnings };
  }
  const parsed = parseProjectConfig(projectFile.sections[CONFIG_KEY], projectFile.path);
  const applied = applyProjectSettings(user.config, parsed.settings, projectFile.path);
  warnings.push(...projectFile.warnings, ...parsed.warnings, ...applied.warnings);
  return { config: applied.config, warnings };
}
