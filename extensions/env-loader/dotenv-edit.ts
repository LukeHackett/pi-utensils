import { locateAssignments, splitLines } from "./dotenv.ts";

const BARE_VALUE_RE = /^[A-Za-z0-9_@%+=:,./-]*$/;

/** Formats a value so that `parseDotenv` reads back exactly the same string. */
export function formatValue(value: string): string {
  if (BARE_VALUE_RE.test(value)) {
    return value;
  }
  const escaped = value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\$/g, "\\$")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");
  return `"${escaped}"`;
}

/** Names of the variables defined in the text, in file order, without duplicates. */
export function listKeys(text: string): string[] {
  return [...new Set(locateAssignments(text).assignments.map((assignment) => assignment.key))];
}

export function hasKey(text: string, key: string): boolean {
  return locateAssignments(text).assignments.some((assignment) => assignment.key === key);
}

/** `splitLines` drops a leading byte order mark, so edits put it back. */
function bomOf(text: string): string {
  return text.startsWith("\uFEFF") ? "\uFEFF" : "";
}

function lineEnding(text: string): string {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

/**
 * Sets `key` to `value`. An existing definition (the last one, when the name appears twice) is
 * replaced in place and keeps its `export` prefix; otherwise a line is appended. Comments, blank
 * lines and all other entries are left untouched.
 */
export function setVar(
  text: string,
  key: string,
  value: string,
): { text: string; replaced: boolean } {
  const eol = lineEnding(text);
  const target = locateAssignments(text)
    .assignments.filter((assignment) => assignment.key === key)
    .at(-1);
  if (!target) {
    const separator = text === "" || text.endsWith("\n") ? "" : eol;
    return { text: `${text}${separator}${key}=${formatValue(value)}${eol}`, replaced: false };
  }
  const lines = splitLines(text);
  const first = lines[target.startLine] ?? "";
  const indent = /^[ \t]*/.exec(first)?.[0] ?? "";
  const exported = /^\s*export\s+/.test(first) ? "export " : "";
  const carriageReturn = (lines[target.endLine] ?? "").endsWith("\r") ? "\r" : "";
  const line = `${indent}${exported}${key}=${formatValue(value)}${carriageReturn}`;
  lines.splice(target.startLine, target.endLine - target.startLine + 1, line);
  return { text: bomOf(text) + lines.join("\n"), replaced: true };
}

/** Removes every definition of `key`. Returns how many definitions were removed. */
export function deleteVar(text: string, key: string): { text: string; removed: number } {
  const targets = locateAssignments(text).assignments.filter(
    (assignment) => assignment.key === key,
  );
  if (targets.length === 0) {
    return { text, removed: 0 };
  }
  const lines = splitLines(text);
  for (const target of targets.reverse()) {
    lines.splice(target.startLine, target.endLine - target.startLine + 1);
  }
  return { text: bomOf(text) + lines.join("\n"), removed: targets.length };
}
