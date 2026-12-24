// cspell:ignore bcompgen bgetenv
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, resolve, sep } from "node:path";
import { expandHome } from "./config.ts";

const PATH_FIELDS = ["path", "file", "filePath", "file_path"];

/** Tools that change files. The settings file may be read by the model but not written. */
const WRITE_TOOLS = new Set(["write", "edit"]);

function realpathSafe(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    try {
      return resolve(realpathSync(dirname(path)), basename(path));
    } catch {
      return path;
    }
  }
}

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Spellings of an absolute path that a shell command may use: absolute, `~/`, `$HOME/`. */
function shellSpellings(absolute: string): string[] {
  const spellings = [absolute];
  const home = homedir();
  if (absolute.startsWith(home + sep)) {
    const rest = absolute.slice(home.length + 1);
    spellings.push(`~/${rest}`, `$HOME/${rest}`, `\${HOME}/${rest}`);
  }
  return spellings;
}

/**
 * Recognises one file, in any spelling, inside a shell command or as a path. Comparison is
 * case-insensitive. A file counts as named when the command gives its path, or gives its folder
 * and its bare name separately (`cd ~/.pi/agent && cat env`).
 */
class ProtectedFile {
  private readonly dirs: Set<string>;
  private readonly bases: Set<string>;
  private readonly real: string;
  private readonly fileRe: RegExp;
  private readonly dirRe: RegExp;
  private readonly baseRe: RegExp;
  readonly path: string;

  constructor(
    path: string,
    readonly siblings: boolean,
  ) {
    this.path = resolve(path);
    const realPath = realpathSafe(this.path);
    this.real = realPath.toLowerCase();
    const forms = [...new Set([this.path, realPath])];
    this.dirs = new Set(forms.map((form) => dirname(form).toLowerCase()));
    this.bases = new Set(forms.map((form) => basename(form).toLowerCase()));

    const files = new Set<string>();
    const dirs = new Set<string>();
    for (const form of forms) {
      for (const spelling of shellSpellings(form)) {
        files.add(escapeRe(spelling));
      }
      for (const spelling of shellSpellings(dirname(form))) {
        dirs.add(escapeRe(spelling));
      }
      const parent = basename(dirname(form));
      files.add(`${escapeRe(parent)}/${escapeRe(basename(form))}`);
      dirs.add(escapeRe(`${basename(dirname(dirname(form)))}/${parent}`));
    }
    this.fileRe = new RegExp(`(?:${[...files].join("|")})(?![A-Za-z0-9_-])`, "i");
    this.dirRe = new RegExp(`(?:${[...dirs].join("|")})(?![A-Za-z0-9_-])`, "i");
    const bases = [...this.bases].map(escapeRe).join("|");
    this.baseRe = new RegExp(`(?<![A-Za-z0-9_.-])(?:${bases})(?![A-Za-z0-9_-])`, "i");
  }

  matchesPath(raw: string, cwd: string): boolean {
    let path = raw.trim();
    if (path.startsWith("@")) {
      path = path.slice(1);
    }
    if (!path) {
      return false;
    }
    const absolute = resolve(cwd, expandHome(path));
    for (const candidate of new Set([absolute, realpathSafe(absolute)])) {
      const lower = candidate.toLowerCase();
      if (lower === this.real) {
        return true;
      }
      if (!this.siblings || !this.dirs.has(dirname(lower))) {
        continue;
      }
      const base = basename(lower);
      for (const protectedBase of this.bases) {
        if (base === protectedBase || base.startsWith(`${protectedBase}.`)) {
          return true;
        }
      }
    }
    return false;
  }

  matchesCommand(command: string): boolean {
    return this.fileRe.test(command) || (this.dirRe.test(command) && this.baseRe.test(command));
  }

  /** True when the command redirects output into a file with this file's name. */
  redirectsInto(command: string): boolean {
    const bases = [...this.bases].map(escapeRe).join("|");
    return new RegExp(`>>?\\s*['"]?(?:[^\\s'"]*/)?(?:${bases})(?![A-Za-z0-9_-])`, "i").test(
      command,
    );
  }
}

/** Commands that change or remove a file named in their arguments. */
const WRITE_COMMAND_RE =
  /\b(?:tee|mv|cp|rm|ln|dd|truncate|install|patch|ed|shred|unlink|touch)\b|\b(?:sed|perl|ruby)\b[^|;&]*\s-[a-zA-Z]*i/;

/**
 * Decides whether file paths and commands touch the protected env file, and whether they change
 * the protected settings file. Reading the settings file is allowed.
 */
export class PathGuard {
  private readonly env: ProtectedFile;
  private readonly settings: ProtectedFile[];

  constructor(envPath: string, settingsPaths: string[] = []) {
    this.env = new ProtectedFile(envPath, true);
    this.settings = settingsPaths.map((path) => new ProtectedFile(path, false));
  }

  isProtectedPath(raw: string, cwd: string): boolean {
    return this.env.matchesPath(raw, cwd);
  }

  /** Returns the first path-like argument that points at the protected env file. */
  protectedArgument(input: Record<string, unknown>, cwd: string): string | undefined {
    return this.findArgument(input, (path) => this.env.matchesPath(path, cwd));
  }

  /** Returns the path-like argument with which a file-changing tool would modify the settings file. */
  protectedWriteArgument(
    toolName: string,
    input: Record<string, unknown>,
    cwd: string,
  ): string | undefined {
    if (!WRITE_TOOLS.has(toolName)) {
      return undefined;
    }
    return this.findArgument(input, (path) =>
      this.settings.some((file) => file.matchesPath(path, cwd)),
    );
  }

  private findArgument(
    input: Record<string, unknown>,
    matches: (path: string) => boolean,
  ): string | undefined {
    for (const field of PATH_FIELDS) {
      const value = input[field];
      if (typeof value === "string" && matches(value)) {
        return value;
      }
    }
    return undefined;
  }

  /** Returns a reason if the shell command may expose the env file or the environment. */
  checkCommand(command: string): string | undefined {
    if (this.env.matchesCommand(command)) {
      return "the command references the protected env file";
    }
    for (const rule of DUMP_RULES) {
      if (rule.re.test(command)) {
        return `the command may print environment variables (${rule.name})`;
      }
    }
    for (const file of this.settings) {
      if (
        file.matchesCommand(command) &&
        (WRITE_COMMAND_RE.test(command) || file.redirectsInto(command))
      ) {
        return "the command may change the env-loader settings file";
      }
    }
    return undefined;
  }

  /**
   * Whether a line of search output comes from the protected env file. `grep` prints
   * `path:line: text` or `path-line- text` and `find` prints the bare path, with paths relative to
   * the searched directory, so each spelling is resolved the way the shell would.
   */
  isProtectedOutputLine(line: string, roots: string[]): boolean {
    const candidates = new Set<string>([line]);
    const prefix = /^(.+?)(?::\d+:|-\d+-)(?:\s|$)/.exec(line)?.[1];
    if (prefix) {
      candidates.add(prefix);
    }
    return roots.some((root) =>
      [...candidates].some((candidate) => this.env.matchesPath(candidate, root)),
    );
  }

  /** Removes the lines of search output that come from the protected env file. */
  filterSearchOutput(text: string, roots: string[]): string {
    const lines = text.split("\n");
    const kept = lines.filter((line) => !this.isProtectedOutputLine(line, roots));
    return kept.length === lines.length ? text : kept.join("\n");
  }
}

/**
 * Folders that search output is relative to: the working directory and the searched path, or the
 * folder that holds it when it is a file.
 */
export function searchRoots(cwd: string, searchPath?: string): string[] {
  const roots = [cwd];
  if (searchPath) {
    const absolute = resolve(cwd, expandHome(searchPath.replace(/^@/, "")));
    roots.push(absolute, dirname(absolute));
  }
  return roots;
}

const STOP = String.raw`(?=$|[\s;&|)<>])`;
/** Where a command word can start: the line start, after a separator or quote, or behind a wrapper. */
const START = String.raw`(?:^|[;&|(\`]|(?<![\w./-])(?:sudo|exec|command|nohup|time|xargs|nice|eval)\s|\s-c\s+['"]?)\s*`;
/** What may follow a bare command word: the end, a separator or a closing quote. */
const END = `(?:$|[;&|)<>'"])`;
/** What follows a whole-object use such as `console.log(process.env)`, as opposed to `process.env.HOME`. */
const WHOLE_OBJECT = String.raw`(?=\s*(?:[)}\],:;]|$)|\.(?:entries|keys|values|items|copy)\b)`;

const DUMP_RULES: { name: string; re: RegExp }[] = [
  {
    name: "env",
    // `env`, `env -0`, `env -u NAME`: options only, so `env -i make` and `env FOO=1 make` still run.
    re: new RegExp(String.raw`${START}env(?:\s+(?:-u\s+\S+|-[A-Za-z0-9-]+))*\s*${END}`, "m"),
  },
  { name: "printenv", re: new RegExp(`${START}printenv${STOP}`, "m") },
  { name: "export", re: new RegExp(String.raw`${START}export\s*${END}`, "m") },
  { name: "export -p", re: /\bexport\s+-p\b/ },
  { name: "declare -x/-p", re: /\bdeclare\s+-[a-zA-Z]*[xp]/ },
  { name: "typeset -x/-p", re: /\btypeset\s+-[a-zA-Z]*[xp]/ },
  { name: "set", re: new RegExp(String.raw`${START}set\s*${END}`, "m") },
  { name: "compgen -e/-v", re: /\bcompgen\s+-[a-zA-Z]*[ev]/ },
  { name: "/proc environ", re: /\/proc\/\S*\/environ\b/ },
  { name: "os.environ", re: new RegExp(String.raw`\bos\.environ\b${WHOLE_OBJECT}`) },
  {
    name: "node -p",
    re: /\b(?:node|nodejs|bun|deno)\s+(?:-\S+\s+)*-[a-zA-Z]*p\s+['"]\s*process\.env\s*['"]/,
  },
  { name: "process.env", re: new RegExp(String.raw`\bprocess\.env\b${WHOLE_OBJECT}`) },
  {
    name: "ENV hash",
    re: /\$ENV\{|%ENV\b|\bENV\.(?:to_h|to_a|each|map|select|sort|inspect|keys|values)\b/,
  },
  { name: "ENV object", re: /\b(?:p|pp|puts|print)\s+ENV\s*(?:$|[;)'"])/m },
  { name: "jq env", re: /\bjq\b[^|;&]*(?:(?<![\w.])env(?![\w.-])|\$ENV\b)/ },
  { name: "getenv", re: /\bSystem\.getenv\(\s*\)|\bgetenv\s*\(\s*\)/ },
];
