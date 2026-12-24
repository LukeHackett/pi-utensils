const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

function decodePart(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return undefined;
  }
}

function splitJwt(value: string): [string, string, string] | undefined {
  const parts = value.split(".");
  const [header, payload, signature] = parts;
  if (parts.length !== 3 || !header || !payload || !signature) {
    return undefined;
  }
  return parts.every((part) => BASE64URL_RE.test(part)) ? [header, payload, signature] : undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True when the value has the shape of a JWT: three base64url parts whose header is a JSON object. */
export function looksLikeJwt(value: string): boolean {
  const parts = splitJwt(value);
  return parts !== undefined && isObject(decodePart(parts[0]));
}

/** Returns the `exp` claim as epoch milliseconds, or undefined if the value has none. */
export function jwtExpiry(value: string): number | undefined {
  const parts = splitJwt(value);
  if (!parts) {
    return undefined;
  }
  const payload = decodePart(parts[1]);
  if (!isObject(payload)) {
    return undefined;
  }
  const exp = payload.exp;
  return typeof exp === "number" && Number.isFinite(exp) ? exp * 1000 : undefined;
}
