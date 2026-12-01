import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir } from "@earendil-works/pi-coding-agent";

/** File name shared by every Pi Utensils extension. Each extension owns one named key in it. */
export const CONFIG_FILE_NAME = "pi-utensils.json";

/** Highest `version` value this code understands. */
export const SUPPORTED_CONFIG_VERSION = 1;

export interface ConfigFileResult {
  /** Absolute path that was read. */
  path: string;
  /**
   * Top-level keys of the file other than `version`, left untouched so each extension can validate
   * its own key. Empty when the file is missing, unreadable, invalid or from a newer version.
   */
  sections: Record<string, unknown>;
  /** Human-readable problems. A missing file is not a problem. */
  warnings: string[];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** User-level config: `<agent dir>/pi-utensils.json`. */
export function userConfigPath(): string {
  return join(getAgentDir(), CONFIG_FILE_NAME);
}

/** Project-level config: `<cwd>/<config dir>/pi-utensils.json`. */
export function projectConfigPath(cwd: string): string {
  return join(cwd, CONFIG_DIR_NAME, CONFIG_FILE_NAME);
}

/** Reads one config file. Never throws: problems are reported through `warnings`. */
export async function readConfigFile(path: string): Promise<ConfigFileResult> {
  const result: ConfigFileResult = { path, sections: {}, warnings: [] };

  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    // ENOTDIR: a parent of the path is a file, so there is no config file to read.
    if (isErrnoException(error) && (error.code === "ENOENT" || error.code === "ENOTDIR")) {
      return result;
    }
    result.warnings.push(`Could not read ${path}: ${errorMessage(error)}`);
    return result;
  }

  let parsed: unknown;
  try {
    // JSON.parse rejects a leading BOM, which some editors add.
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    result.warnings.push(`Ignoring ${path}: invalid JSON (${errorMessage(error)})`);
    return result;
  }

  if (!isRecord(parsed)) {
    result.warnings.push(`Ignoring ${path}: expected a JSON object at the top level`);
    return result;
  }

  const { version, ...sections } = parsed;
  if (version !== undefined) {
    if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
      result.warnings.push(`Ignoring ${path}: "version" must be a positive whole number`);
      return result;
    }
    if (version > SUPPORTED_CONFIG_VERSION) {
      result.warnings.push(
        `Ignoring ${path}: "version" is ${version} but this release only understands version ${SUPPORTED_CONFIG_VERSION}. Update pi-utensils.`,
      );
      return result;
    }
  }

  result.sections = sections;
  return result;
}

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
