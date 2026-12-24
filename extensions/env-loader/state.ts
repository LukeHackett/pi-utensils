import { readFile, stat } from "node:fs/promises";
import { defaultConfig, type EnvConfig, loadConfig, type ProjectScope } from "./config.ts";
import { parseDotenv } from "./dotenv.ts";
import { jwtExpiry, looksLikeJwt } from "./jwt.ts";
import { Redactor } from "./redactor.ts";

const SENSITIVE_NAME_RE = /(TOKEN|SECRET|KEY|PASSWORD|PASSWD|CREDENTIAL|PRIVATE)/i;
const DAY_MS = 86_400_000;

export type RedactMode = "redacted" | "exposed" | "short";

export interface EnvEntry {
  key: string;
  mode: RedactMode;
  expiresAt?: number;
}

export interface ExpiryWarning {
  key: string;
  expiresAt: number;
  expired: boolean;
}

export type LoadKind = "ok" | "missing" | "error";

function modeFor(key: string, value: string, config: EnvConfig): RedactMode {
  if (config.expose.includes(key)) {
    return "exposed";
  }
  if (config.redact.includes(key)) {
    return "redacted";
  }
  if (SENSITIVE_NAME_RE.test(key) || looksLikeJwt(value)) {
    return value.length >= config.minRedactLength ? "redacted" : "short";
  }
  return "exposed";
}

interface Loaded {
  config: EnvConfig;
  warnings: string[];
  loadedAt: Date;
  kind: LoadKind;
  vars: Map<string, string>;
  entries: EnvEntry[];
  redactor: Redactor;
}

export class EnvState {
  config: EnvConfig = defaultConfig();
  vars = new Map<string, string>();
  entries: EnvEntry[] = [];
  redactor = new Redactor(new Map());
  kind: LoadKind = "missing";
  warnings: string[] = [];
  loadedAt: Date | undefined;

  /**
   * Reads config and env file. Any failure leaves nothing injected (fail closed). The new state is
   * built on the side and swapped in at once, so redaction never switches off while files are read.
   */
  async load(project?: ProjectScope): Promise<void> {
    this.apply(await this.read(project));
  }

  private async read(project?: ProjectScope): Promise<Loaded> {
    const loaded = await loadConfig(project);
    const { config } = loaded;
    const next: Loaded = {
      config,
      warnings: [...loaded.warnings],
      loadedAt: new Date(),
      kind: "missing",
      vars: new Map(),
      entries: [],
      redactor: new Redactor(new Map()),
    };
    const { path } = config;
    let text: string;
    try {
      const info = await stat(path);
      if (process.platform !== "win32" && info.mode & 0o077) {
        next.warnings.push(`${path} is readable by other users (chmod 600 recommended)`);
      }
      text = await readFile(path, "utf8");
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      next.kind = code === "ENOENT" ? "missing" : "error";
      next.warnings.push(
        code === "ENOENT" ? `no env file at ${path}` : `cannot read ${path} (${code ?? "error"})`,
      );
      return next;
    }

    const parsed = parseDotenv(text);
    for (const error of parsed.errors) {
      next.warnings.push(`line ${error.line}: ${error.message}`);
    }
    const secrets = new Map<string, string>();
    for (const [key, value] of parsed.vars) {
      const mode = modeFor(key, value, config);
      if (mode === "redacted") {
        secrets.set(key, value);
      }
      next.entries.push({ key, mode, expiresAt: jwtExpiry(value) });
    }
    next.vars = parsed.vars;
    next.redactor = new Redactor(secrets);
    next.kind = "ok";
    return next;
  }

  private apply(next: Loaded): void {
    this.config = next.config;
    this.warnings = next.warnings;
    this.loadedAt = next.loadedAt;
    this.kind = next.kind;
    this.vars = next.vars;
    this.entries = next.entries;
    this.redactor = next.redactor;
  }

  clear(): void {
    this.vars = new Map();
    this.entries = [];
    this.redactor = new Redactor(new Map());
    this.kind = "missing";
    this.warnings = [];
    this.loadedAt = undefined;
  }

  expiryWarnings(now: number = Date.now()): ExpiryWarning[] {
    const limit = now + this.config.expiryWarnDays * DAY_MS;
    const warnings: ExpiryWarning[] = [];
    for (const entry of this.entries) {
      if (entry.expiresAt === undefined || entry.expiresAt > limit) {
        continue;
      }
      warnings.push({
        key: entry.key,
        expiresAt: entry.expiresAt,
        expired: entry.expiresAt <= now,
      });
    }
    return warnings;
  }
}
