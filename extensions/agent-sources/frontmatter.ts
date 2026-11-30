import { parseFrontmatter } from "@earendil-works/pi-coding-agent";
import { stringify } from "yaml";

/** Pi rejects skill descriptions longer than this. The same limit is applied to prompts. */
export const MAX_DESCRIPTION_LENGTH = 1024;

/** How much of a prompt's first line Pi uses when a prompt has no description. */
const DERIVED_DESCRIPTION_LENGTH = 60;

export type TagResult =
  | {
      ok: true;
      /** The file's new content: the original with its description tagged. */
      content: string;
      /** The tagged description. */
      description: string;
      /** The `name` declared in the frontmatter, when there is one. */
      name: string | undefined;
    }
  | { ok: false; reason: string };

/** Prefixes a description with `[providerId]`, keeping the result within Pi's length limit. */
export function tagDescription(description: string, providerId: string): string {
  const tag = `[${providerId}]`;
  const tagged =
    description === "" || description.startsWith(tag)
      ? description || tag
      : `${tag} ${description}`;
  if (tagged.length <= MAX_DESCRIPTION_LENGTH) {
    return tagged;
  }
  // Leave room for the ellipsis, and never cut a surrogate pair in half.
  let cut = MAX_DESCRIPTION_LENGTH - 1;
  const lastKept = tagged.charCodeAt(cut - 1);
  if (lastKept >= 0xd800 && lastKept <= 0xdbff) {
    cut -= 1;
  }
  return `${tagged.slice(0, cut)}…`;
}

/**
 * Tags a `SKILL.md`. A skill must declare a text description, as Pi skips skills without one.
 */
export function tagSkillFile(content: string, providerId: string): TagResult {
  const parsed = parse(content);
  if (!parsed.ok) {
    return parsed;
  }
  const { frontmatter, body } = parsed;
  if (typeof frontmatter.description !== "string" || frontmatter.description.trim() === "") {
    return { ok: false, reason: "it has no description" };
  }
  return render(frontmatter, body, frontmatter.description.trim(), providerId);
}

/**
 * Tags a prompt file. A prompt without a description gets one from its first non-empty line, the
 * same way Pi would, so every prompt shows where it came from.
 */
export function tagPromptFile(content: string, providerId: string): TagResult {
  const parsed = parse(content);
  if (!parsed.ok) {
    return parsed;
  }
  const { frontmatter, body } = parsed;
  const declared =
    typeof frontmatter.description === "string" ? frontmatter.description.trim() : "";
  return render(frontmatter, body, declared || firstLine(body), providerId);
}

type Parsed =
  | { ok: true; frontmatter: Record<string, unknown>; body: string }
  | { ok: false; reason: string };

function parse(content: string): Parsed {
  try {
    const { frontmatter, body } = parseFrontmatter(content);
    if (typeof frontmatter !== "object" || frontmatter === null || Array.isArray(frontmatter)) {
      return { ok: false, reason: "its frontmatter is not a set of key/value pairs" };
    }
    return { ok: true, frontmatter, body };
  } catch (error) {
    const first = (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";
    const message = first.replace(/:\s*$/, "");
    return { ok: false, reason: `its frontmatter is not valid YAML (${message})` };
  }
}

function render(
  frontmatter: Record<string, unknown>,
  body: string,
  description: string,
  providerId: string,
): TagResult {
  const tagged = tagDescription(description, providerId);
  const yaml = stringify({ ...frontmatter, description: tagged }, { lineWidth: 0 }).trimEnd();
  const name =
    typeof frontmatter.name === "string" && frontmatter.name.trim() !== ""
      ? frontmatter.name.trim()
      : undefined;
  return { ok: true, content: `---\n${yaml}\n---\n\n${body}\n`, description: tagged, name };
}

function firstLine(body: string): string {
  const line = body
    .split("\n")
    .map((text) => text.trim())
    .find((text) => text !== "");
  if (line === undefined) {
    return "";
  }
  return line.length > DERIVED_DESCRIPTION_LENGTH
    ? `${line.slice(0, DERIVED_DESCRIPTION_LENGTH)}...`
    : line;
}
