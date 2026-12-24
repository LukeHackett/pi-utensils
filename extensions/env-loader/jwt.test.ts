// cspell:ignore Nvbg
import { describe, expect, it } from "vitest";
import { jwtExpiry, looksLikeJwt } from "./jwt.ts";

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const jwt = (payload: unknown, header: unknown = { alg: "HS256" }) =>
  `${encode(header)}.${encode(payload)}.c2ln`;

describe("looksLikeJwt", () => {
  it("accepts three base64url parts with a JSON object header", () => {
    expect(looksLikeJwt(jwt({}))).toBe(true);
  });

  it.each([
    ["wrong part count", "a.b"],
    ["empty part", "a..c"],
    ["characters outside base64url", "a.b.c!"],
    ["header that is not JSON", "bm90anNvbg.e30.c2ln"],
    ["header that is an array", `${encode([1])}.e30.c2ln`],
    ["plain text", "hello"],
  ])("rejects %s", (_name, value) => {
    expect(looksLikeJwt(value)).toBe(false);
  });
});

describe("jwtExpiry", () => {
  it("returns exp in milliseconds", () => {
    expect(jwtExpiry(jwt({ exp: 1_700_000_000 }))).toBe(1_700_000_000_000);
  });

  it("returns undefined without a numeric exp", () => {
    expect(jwtExpiry(jwt({}))).toBeUndefined();
    expect(jwtExpiry(jwt({ exp: "soon" }))).toBeUndefined();
  });

  it("returns undefined for a payload that is not an object or not JSON", () => {
    expect(jwtExpiry(`${encode({})}.${encode(5)}.c2ln`)).toBeUndefined();
    expect(jwtExpiry(`${encode({})}.bm90anNvbg.c2ln`)).toBeUndefined();
  });

  it("returns undefined for values that are not JWTs", () => {
    expect(jwtExpiry("plain")).toBeUndefined();
  });
});
