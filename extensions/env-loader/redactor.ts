import { StringDecoder } from "node:string_decoder";

interface Variant {
  text: string;
  label: string;
}

export interface ScanResult {
  out: string;
  /** Unprocessed tail that could still become a secret once more input arrives. */
  rest: string;
}

/** Encoded forms shorter than this match too much unrelated text to be worth redacting. */
const MIN_ENCODED_LENGTH = 8;

/**
 * Base64 of a secret changes with the secret's offset inside the encoded text. This returns the
 * part of the encoding that stays the same for each of the three possible offsets, so a secret
 * inside a larger encoded string (for example `user:TOKEN` in a Basic auth header) is still found.
 */
function base64Forms(bytes: Buffer): string[] {
  const forms: string[] = [];
  const skipChars = [0, 2, 3];
  const trailingChars = [0, 1, 1];
  for (const offset of [0, 1, 2]) {
    const padded = Buffer.concat([Buffer.alloc(offset, 0x41), bytes]);
    const trim = trailingChars[padded.length % 3] ?? 0;
    for (const encoding of ["base64", "base64url"] as const) {
      const text = padded.toString(encoding).replace(/=+$/, "");
      const stable = text.slice(skipChars[offset] ?? 0, text.length - trim);
      if (stable.length >= MIN_ENCODED_LENGTH) {
        forms.push(stable);
      }
    }
  }
  return forms;
}

function encodedForms(value: string): string[] {
  const bytes = Buffer.from(value, "utf8");
  return [
    value,
    bytes.toString("base64"),
    bytes.toString("base64url"),
    encodeURIComponent(value),
    JSON.stringify(value).slice(1, -1),
    ...base64Forms(bytes),
  ];
}

/** Replaces known secret values (and common encodings of them) with `[REDACTED:KEY]`. */
export class Redactor {
  private readonly byFirstChar = new Map<string, Variant[]>();
  readonly size: number;

  constructor(secrets: Map<string, string>) {
    const seen = new Set<string>();
    const variants: Variant[] = [];
    for (const [key, value] of secrets) {
      for (const text of encodedForms(value)) {
        if (!text || seen.has(text)) {
          continue;
        }
        seen.add(text);
        variants.push({ text, label: `[REDACTED:${key}]` });
      }
    }
    variants.sort((a, b) => b.text.length - a.text.length);
    for (const variant of variants) {
      const first = variant.text.charAt(0);
      const list = this.byFirstChar.get(first);
      if (list) {
        list.push(variant);
      } else {
        this.byFirstChar.set(first, [variant]);
      }
    }
    this.size = variants.length;
  }

  get active(): boolean {
    return this.size > 0;
  }

  /** Scans `text`; when `final` is false a possible partial secret at the end is returned in `rest`. */
  scan(text: string, final: boolean): ScanResult {
    if (!this.active) {
      return { out: text, rest: "" };
    }
    let out = "";
    let plainStart = 0;
    let i = 0;
    while (i < text.length) {
      const candidates = this.byFirstChar.get(text.charAt(i));
      if (candidates) {
        // A longer secret may still be arriving that starts with what is here. Wait for it, so
        // that a shorter secret which is its prefix does not leave the rest of it behind.
        if (!final) {
          const tail = text.slice(i);
          if (
            candidates.some(
              (variant) => variant.text.length > tail.length && variant.text.startsWith(tail),
            )
          ) {
            out += text.slice(plainStart, i);
            return { out, rest: tail };
          }
        }
        const hit = candidates.find((variant) => text.startsWith(variant.text, i));
        if (hit) {
          out += text.slice(plainStart, i) + hit.label;
          i += hit.text.length;
          plainStart = i;
          continue;
        }
      }
      i++;
    }
    out += text.slice(plainStart);
    return { out, rest: "" };
  }

  redact(text: string): string {
    return this.scan(text, true).out;
  }

  /** Redacts every string inside a JSON-like value. Returns the same reference when nothing changed. */
  redactDeep<T>(value: T): T {
    if (!this.active) {
      return value;
    }
    if (typeof value === "string") {
      return this.redact(value) as T;
    }
    if (Array.isArray(value)) {
      const next = value.map((item) => this.redactDeep(item));
      return (next.some((item, index) => item !== value[index]) ? next : value) as T;
    }
    if (value && typeof value === "object") {
      let changed = false;
      const next: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(value)) {
        const redacted = this.redactDeep(item);
        changed ||= redacted !== item;
        next[key] = redacted;
      }
      return (changed ? next : value) as T;
    }
    return value;
  }

  createStream(): RedactStream {
    return new RedactStream(this);
  }
}

/** Redacts a byte stream, holding back only a tail that might be the start of a secret. */
export class RedactStream {
  private readonly decoder = new StringDecoder("utf8");
  private pending = "";
  private readonly redactor: Redactor;

  constructor(redactor: Redactor) {
    this.redactor = redactor;
  }

  push(chunk: Buffer): Buffer | undefined {
    const text = this.pending + this.decoder.write(chunk);
    const { out, rest } = this.redactor.scan(text, false);
    this.pending = rest;
    return out ? Buffer.from(out, "utf8") : undefined;
  }

  end(): Buffer | undefined {
    const text = this.pending + this.decoder.end();
    this.pending = "";
    const out = this.redactor.scan(text, true).out;
    return out ? Buffer.from(out, "utf8") : undefined;
  }
}
