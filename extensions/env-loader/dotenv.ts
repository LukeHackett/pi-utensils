export interface ParseError {
  line: number;
  message: string;
}

export interface ParseResult {
  vars: Map<string, string>;
  errors: ParseError[];
}

const KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
// `[\s\S]` rather than `.`, which stops at U+2028 and U+2029 and would reject a value holding them.
const ASSIGN_RE = /^([^=\s]+)\s*=\s*([\s\S]*)$/;

function unescapeDouble(s: string): string {
  return s.replace(/\\([nrt"\\$])/g, (_match, c: string) => {
    switch (c) {
      case "n":
        return "\n";
      case "r":
        return "\r";
      case "t":
        return "\t";
      default:
        return c;
    }
  });
}

type Quoted = { value: string; lastLine: number } | { error: string };

/**
 * Reads a quoted value that starts at `first` (which begins with the quote character) and may
 * continue over the following lines, as PEM keys do.
 */
function readQuoted(lines: string[], start: number, first: string, quote: '"' | "'"): Quoted {
  let text = first;
  let lineIndex = start;
  for (;;) {
    let end = -1;
    for (let j = 1; j < text.length; j++) {
      if (quote === '"' && text[j] === "\\") {
        j++;
      } else if (text[j] === quote) {
        end = j;
        break;
      }
    }
    if (end >= 0) {
      const tail = text.slice(end + 1).trim();
      if (tail && !tail.startsWith("#")) {
        return { error: "unexpected text after closing quote" };
      }
      const body = text.slice(1, end);
      return { value: quote === '"' ? unescapeDouble(body) : body, lastLine: lineIndex };
    }
    lineIndex++;
    const next = lines[lineIndex];
    if (next === undefined) {
      return { error: `unterminated ${quote === '"' ? "double" : "single"} quote` };
    }
    text += `\n${next.replace(/\r$/, "")}`;
  }
}

/** One `KEY=value` entry and the lines it occupies (zero-based, inclusive). */
export interface Assignment {
  key: string;
  value: string;
  startLine: number;
  endLine: number;
}

/** Returns a message when `key` cannot be used as a variable name, otherwise undefined. */
export function validateKeyName(key: string): string | undefined {
  if (!KEY_RE.test(key)) {
    return "invalid variable name";
  }
  if (key.startsWith("PI_")) {
    return "names starting with PI_ are reserved";
  }
  return undefined;
}

/** Splits text into the lines that `locateAssignments` reports positions for. */
export function splitLines(text: string): string[] {
  return text.replace(/^\uFEFF/, "").split("\n");
}

/**
 * Finds every valid assignment, in file order, together with the lines it spans. Error messages
 * carry line numbers only, never values.
 */
export function locateAssignments(text: string): {
  assignments: Assignment[];
  errors: ParseError[];
} {
  const assignments: Assignment[] = [];
  const errors: ParseError[] = [];
  const lines = splitLines(text);
  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const line = (lines[i] ?? "").trim().replace(/^export\s+/, "");
    if (!line || line.startsWith("#")) {
      continue;
    }
    const match = ASSIGN_RE.exec(line);
    const key = match?.[1];
    const rest = match?.[2];
    if (key === undefined || rest === undefined) {
      errors.push({ line: lineNo, message: "expected KEY=value" });
      continue;
    }
    const quote = rest.startsWith('"') ? '"' : rest.startsWith("'") ? "'" : undefined;
    // Read a quoted value before judging the name, so that the lines inside a value that is
    // rejected for its name are skipped instead of being read as assignments of their own.
    const quoted = quote ? readQuoted(lines, i, rest, quote) : undefined;
    const keyError = validateKeyName(key);
    if (keyError) {
      errors.push({ line: lineNo, message: keyError });
      if (quoted && "lastLine" in quoted) {
        i = quoted.lastLine;
      }
      continue;
    }
    if (!quoted) {
      assignments.push({
        key,
        value: rest.replace(/\s+#.*$/, "").trim(),
        startLine: i,
        endLine: i,
      });
      continue;
    }
    if ("error" in quoted) {
      errors.push({ line: lineNo, message: quoted.error });
      continue;
    }
    assignments.push({ key, value: quoted.value, startLine: i, endLine: quoted.lastLine });
    i = quoted.lastLine;
  }
  return { assignments, errors };
}

/**
 * Parses dotenv text. Supports `export KEY=value`, single and double quotes (which may span
 * lines), and `#` comments. A later duplicate wins.
 */
export function parseDotenv(text: string): ParseResult {
  const { assignments, errors } = locateAssignments(text);
  const vars = new Map<string, string>();
  for (const assignment of assignments) {
    vars.set(assignment.key, assignment.value);
  }
  return { vars, errors };
}
