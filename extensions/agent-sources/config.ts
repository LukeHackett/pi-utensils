import {
  isRecord,
  projectConfigPath,
  readConfigFile,
  userConfigPath,
} from "../../lib/config/index.ts";
import { isProviderId, PROVIDER_IDS, type ProviderId } from "./providers.ts";

/** Key that holds this extension's settings in `pi-utensils.json`. */
export const CONFIG_KEY = "agentSources";

/** Settings read from one config file. A key is absent when that file does not set it. */
export interface ConfigLayer {
  providers?: ProviderId[];
  skipTrust?: boolean;
}

export interface LoadedLayer {
  layer: ConfigLayer;
  warnings: string[];
}

/** Effective settings once the user and project layers are combined. */
export interface AgentSourcesConfig {
  /** Enabled providers, in precedence order. */
  providers: ProviderId[];
  skipTrust: boolean;
}

export type LayerOrigin = "user" | "project";

/**
 * Validates the `agentSources` value from one config file. Bad entries are dropped with a warning so
 * the rest of the settings still apply.
 */
export function parseLayer(raw: unknown, origin: LayerOrigin, path: string): LoadedLayer {
  const layer: ConfigLayer = {};
  const warnings: string[] = [];

  if (raw === undefined) {
    return { layer, warnings };
  }
  if (!isRecord(raw)) {
    warnings.push(`Ignoring "${CONFIG_KEY}" in ${path}: expected an object`);
    return { layer, warnings };
  }

  if (raw.providers !== undefined) {
    if (Array.isArray(raw.providers)) {
      layer.providers = parseProviders(raw.providers, path, warnings);
    } else {
      warnings.push(
        `Ignoring "${CONFIG_KEY}.providers" in ${path}: expected a list of provider ids`,
      );
    }
  }

  if (raw.skipTrust !== undefined) {
    if (origin === "project") {
      warnings.push(
        `Ignoring "${CONFIG_KEY}.skipTrust" in ${path}: it only applies in your user config (${userConfigPath()}), because a repository must not be able to turn off its own trust check`,
      );
    } else if (typeof raw.skipTrust === "boolean") {
      layer.skipTrust = raw.skipTrust;
    } else {
      warnings.push(`Ignoring "${CONFIG_KEY}.skipTrust" in ${path}: expected true or false`);
    }
  }

  return { layer, warnings };
}

function parseProviders(values: unknown[], path: string, warnings: string[]): ProviderId[] {
  const providers: ProviderId[] = [];
  for (const value of values) {
    if (typeof value !== "string") {
      warnings.push(`Ignoring a non-text entry in "${CONFIG_KEY}.providers" in ${path}`);
    } else if (!isProviderId(value)) {
      warnings.push(
        `Ignoring unknown provider "${value}" in ${path}. Known providers: ${PROVIDER_IDS.join(", ")}`,
      );
    } else if (providers.includes(value)) {
      warnings.push(`Ignoring duplicate provider "${value}" in ${path}`);
    } else {
      providers.push(value);
    }
  }
  return providers;
}

/**
 * Combines the layers. The project's provider list replaces the user's rather than merging with it,
 * and only the user layer can set `skipTrust`.
 */
export function mergeLayers(user: ConfigLayer, project: ConfigLayer): AgentSourcesConfig {
  return {
    providers: project.providers ?? user.providers ?? [],
    skipTrust: user.skipTrust ?? false,
  };
}

export async function loadUserLayer(): Promise<LoadedLayer> {
  return loadLayer(userConfigPath(), "user");
}

export async function loadProjectLayer(cwd: string): Promise<LoadedLayer> {
  return loadLayer(projectConfigPath(cwd), "project");
}

async function loadLayer(path: string, origin: LayerOrigin): Promise<LoadedLayer> {
  const file = await readConfigFile(path);
  const parsed = parseLayer(file.sections[CONFIG_KEY], origin, path);
  return { layer: parsed.layer, warnings: [...file.warnings, ...parsed.warnings] };
}
