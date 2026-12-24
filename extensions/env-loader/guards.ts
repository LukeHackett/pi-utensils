import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { expandHome } from "./config.ts";

const PATH_FIELDS = ["path", "file", "filePath", "file_path"];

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

/** Decides whether file paths and commands touch the protected env file. Comparison is case-insensitive. */
export class PathGuard {
  private readonly envPath: string;
  private readonly dirs: Set<string>;
  private readonly bases: Set<string>;
  private readonly realEnv: string;
  private readonly fileRe: RegExp;
  private readonly dirRe: RegExp;
  private readonly baseRe: RegExp;

  constructor(envPath: string) {
    this.envPath = resolve(envPath);
    const realPath = realpathSafe(this.envPath);
    this.realEnv = realPath.toLowerCase();
    const forms = [...new Set([this.envPath, realPath])];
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

  isProtectedPath(raw: string, cwd: string): boolean {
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
      if (lower === this.realEnv) {
        return true;
      }
      if (!this.dirs.has(dirname(lower))) {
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

  /** Returns the first path-like argument that points at a protected file. */
  protectedArgument(input: Record<string, unknown>, cwd: string): string | undefined {
    for (const field of PATH_FIELDS) {
      const value = input[field];
      if (typeof value === "string" && this.isProtectedPath(value, cwd)) {
        return value;
      }
    }
    return undefined;
  }

  /** Returns a reason if the shell command may expose the env file or the environment. */
  checkCommand(command: string): string | undefined {
    if (this.fileRe.test(command)) {
      return "the command references the protected env file";
    }
    // `cd ~/.pi/agent && cat env`: the folder and the bare file name appear separately.
    if (this.dirRe.test(command) && this.baseRe.test(command)) {
      return "the command references the protected env file";
    }
    for (const rule of DUMP_RULES) {
      if (rule.re.test(command)) {
        return `the command may print environment variables (${rule.name})`;
      }
    }
    return undefined;
  }

  /**
   * Spellings of the env file that search output may start a line with: absolute, relative to the
   * working directory, and relative to the directory that was searched.
   */
  outputPrefixes(cwd: string, searchPath?: string): string[] {
    const prefixes = new Set<string>([this.envPath]);
    const roots = [cwd];
    if (searchPath) {
      roots.push(resolve(cwd, expandHome(searchPath.replace(/^@/, ""))));
    }
    for (const root of roots) {
      const rel = relative(root, this.envPath);
      if (rel && !rel.startsWith("..") && !isAbsolute(rel)) {
        prefixes.add(rel).add(`./${rel}`);
      }
    }
    return [...prefixes];
  }
}

const STOP = String.raw`(?=$|[\s;&|)<>])`;
const START = String.raw`(?:^|[;&|(\`])\s*`;
/** What follows a whole-object use such as `console.log(process.env)`, as opposed to `process.env.HOME`. */
const WHOLE_OBJECT = String.raw`(?=\s*(?:[)}\],:;]|$)|\.(?:entries|keys|values|items|copy)\b)`;

const DUMP_RULES: { name: string; re: RegExp }[] = [
  { name: "env", re: new RegExp(`${START}env\\s*(?:$|[;&|)<>])`, "m") },
  { name: "printenv", re: new RegExp(`${START}printenv${STOP}`, "m") },
  { name: "export -p", re: /\bexport\s+-p\b/ },
  { name: "declare -x", re: /\bdeclare\s+-[a-zA-Z]*x/ },
  { name: "typeset -x", re: /\btypeset\s+-[a-zA-Z]*x/ },
  { name: "set", re: new RegExp(`${START}set\\s*(?:$|[;&|)<>])`, "m") },
  { name: "compgen -e", re: /\bcompgen\s+-[a-zA-Z]*e/ },
  { name: "/proc environ", re: /\/proc\/(?:self|\d+|\$\$)\/environ/ },
  { name: "os.environ", re: new RegExp(String.raw`\bos\.environ\b${WHOLE_OBJECT}`) },
  { name: "process.env", re: new RegExp(String.raw`\bprocess\.env\b${WHOLE_OBJECT}`) },
  { name: "ENV hash", re: /\$ENV\{|%ENV\b|\bENV\.to_h\b|\bENV\.each\b/ },
  { name: "getenv", re: /\bSystem\.getenv\(\s*\)|\bgetenv\s*\(\s*\)/ },
];

/** Drops search-result lines that originate from the protected file (grep output is `path:line:text`). */
export function filterSearchOutput(text: string, prefixes: string[]): string {
  const lines = text.split("\n");
  const kept = lines.filter(
    (line) =>
      !prefixes.some(
        (prefix) =>
          line === prefix || line.startsWith(`${prefix}:`) || line.startsWith(`${prefix}-`),
      ),
  );
  return kept.length === lines.length ? text : kept.join("\n");
}
