import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { isRecord, readConfigFile, userConfigPath } from "../../lib/config/index.ts";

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

/** Validates the `envLoader` value. Bad entries are dropped with a warning. */
export function parseConfig(
  raw: unknown,
  configPath: string,
): { config: EnvConfig; warnings: string[] } {
  const config = defaultConfig();
  const warnings: string[] = [];
  if (raw === undefined) {
    return { config, warnings };
  }
  if (!isRecord(raw)) {
    warnings.push(`Ignoring "${CONFIG_KEY}" in ${configPath}: expected an object`);
    return { config, warnings };
  }
  if (raw.path !== undefined) {
    if (typeof raw.path === "string" && raw.path.trim()) {
      config.path = resolve(expandHome(raw.path.trim()));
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
      config[field] = list;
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
      config[field] = value;
    } else {
      warnings.push(
        `Ignoring "${CONFIG_KEY}.${field}" in ${configPath}: expected a non-negative number`,
      );
    }
  }
  return { config, warnings };
}

/**
 * Reads the user-level config. Project config is deliberately not read: a repository must not be
 * able to move the env file or switch off redaction.
 */
export async function loadConfig(): Promise<{ config: EnvConfig; warnings: string[] }> {
  const file = await readConfigFile(userConfigPath());
  const parsed = parseConfig(file.sections[CONFIG_KEY], file.path);
  return { config: parsed.config, warnings: [...file.warnings, ...parsed.warnings] };
}
