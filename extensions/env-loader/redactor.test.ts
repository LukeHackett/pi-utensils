import { describe, expect, it } from "vitest";
import { Redactor } from "./redactor.ts";

const redactor = (secrets: Record<string, string>) =>
  new Redactor(new Map(Object.entries(secrets)));
const b64 = (text: string) => Buffer.from(text).toString("base64");

describe("Redactor.redact", () => {
  it("is inactive and returns text unchanged without secrets", () => {
    const empty = redactor({});
    expect(empty.active).toBe(false);
    expect(empty.redact("anything")).toBe("anything");
    expect(empty.scan("x", false)).toEqual({ out: "x", rest: "" });
  });

  it("replaces every occurrence with a labelled marker", () => {
    expect(redactor({ TOKEN: "s3cr3t-value" }).redact("a s3cr3t-value b s3cr3t-value")).toBe(
      "a [REDACTED:TOKEN] b [REDACTED:TOKEN]",
    );
  });

  it("redacts encoded forms", () => {
    const value = 's3cr3t "value"/+=';
    const r = redactor({ K: value });
    expect(r.redact(b64(value))).toBe("[REDACTED:K]");
    expect(r.redact(Buffer.from(value).toString("base64url"))).toBe("[REDACTED:K]");
    expect(r.redact(encodeURIComponent(value))).toBe("[REDACTED:K]");
    expect(r.redact(JSON.stringify({ v: value }))).toBe('{"v":"[REDACTED:K]"}');
  });

  it.each([
    ["no prefix", ""],
    ["one byte before", "a"],
    ["two bytes before", "ab"],
    ["three bytes before", "abc"],
  ])("redacts base64 of a secret embedded in a larger string (%s)", (_name, prefix) => {
    const r = redactor({ K: "s3cr3t-value" });
    for (const suffix of ["", "x", "xy", "xyz"]) {
      const encoded = b64(`${prefix}s3cr3t-value${suffix}`);
      expect(r.redact(encoded)).toContain("[REDACTED:K]");
    }
  });

  it("redacts a secret inside a Basic auth header", () => {
    const header = `Authorization: Basic ${b64("user:s3cr3t-value")}`;
    expect(redactor({ K: "s3cr3t-value" }).redact(header)).toContain("[REDACTED:K]");
  });

  it("redacts base64 of a 7 character secret embedded at every alignment", () => {
    const r = redactor({ K: "abc1234" });
    for (const prefix of ["", "a", "ab", "abc"]) {
      for (const suffix of ["", "x", "xy", "xyz"]) {
        expect(r.redact(b64(`${prefix}abc1234${suffix}`))).toContain("[REDACTED:K]");
      }
    }
  });

  it("prefers the longest match when secrets overlap", () => {
    const r = redactor({ SHORT: "abcdef", LONG: "abcdefghij" });
    expect(r.redact("abcdefghij")).toBe("[REDACTED:LONG]");
  });

  it("ignores empty secrets", () => {
    expect(redactor({ K: "" }).active).toBe(false);
  });
});

describe("Redactor.scan", () => {
  it("holds back a possible partial secret until more input arrives", () => {
    const r = redactor({ K: "s3cr3t-value" });
    const first = r.scan("data s3cr3", false);
    expect(first).toEqual({ out: "data ", rest: "s3cr3" });
    expect(r.scan(`${first.rest}t-value!`, false)).toEqual({ out: "[REDACTED:K]!", rest: "" });
  });

  it("waits for a longer secret that starts with a shorter one", () => {
    const r = redactor({ SHORT: "abcdef12", LONG: "abcdef12plus99" });
    const first = r.scan("x abcdef12", false);
    expect(first).toEqual({ out: "x ", rest: "abcdef12" });
    expect(r.scan(`${first.rest}plus99 y`, false)).toEqual({ out: "[REDACTED:LONG] y", rest: "" });
    expect(r.scan("x abcdef12", true).out).toBe("x [REDACTED:SHORT]");
    expect(r.scan("abcdef12 more", false).out).toBe("[REDACTED:SHORT] more");
  });

  it("releases a held tail that never completes when the input is final", () => {
    expect(redactor({ K: "s3cr3t-value" }).scan("data s3cr3", true)).toEqual({
      out: "data s3cr3",
      rest: "",
    });
  });
});

describe("Redactor.redactDeep", () => {
  const r = redactor({ K: "s3cr3t-value" });

  it("redacts nested strings", () => {
    expect(r.redactDeep({ a: ["x s3cr3t-value"], b: { c: "s3cr3t-value" }, n: 1 })).toEqual({
      a: ["x [REDACTED:K]"],
      b: { c: "[REDACTED:K]" },
      n: 1,
    });
  });

  it("returns the same reference when nothing changed", () => {
    const value = { a: ["x"], b: { c: "y" }, n: null };
    expect(r.redactDeep(value)).toBe(value);
  });

  it("returns values unchanged when inactive", () => {
    const value = { a: "s3cr3t-value" };
    expect(redactor({}).redactDeep(value)).toBe(value);
  });
});

describe("RedactStream", () => {
  const run = (chunks: Buffer[], r: Redactor) => {
    const stream = r.createStream();
    const parts = chunks.map((chunk) => stream.push(chunk));
    parts.push(stream.end());
    return Buffer.concat(parts.filter((part): part is Buffer => part !== undefined)).toString();
  };

  it("redacts a secret split across chunks", () => {
    const r = redactor({ K: "s3cr3t-value" });
    expect(run([Buffer.from("a s3cr"), Buffer.from("3t-va"), Buffer.from("lue b")], r)).toBe(
      "a [REDACTED:K] b",
    );
  });

  it("redacts a secret split inside a multi-byte character", () => {
    const r = redactor({ K: "pässword-ü" });
    const bytes = Buffer.from("x pässword-ü y");
    const cut = bytes.indexOf(0xc3) + 1;
    expect(run([bytes.subarray(0, cut), bytes.subarray(cut)], r)).toBe("x [REDACTED:K] y");
  });

  it("redacts overlapping secrets split across chunks", () => {
    const r = redactor({ SHORT: "abcdef12", LONG: "abcdef12plus99" });
    expect(run([Buffer.from("x abcdef12"), Buffer.from("plus99 y")], r)).toBe(
      "x [REDACTED:LONG] y",
    );
    expect(run([Buffer.from("x abcdef12"), Buffer.from(" y")], r)).toBe("x [REDACTED:SHORT] y");
  });

  it("flushes a held tail on end", () => {
    expect(run([Buffer.from("tail s3cr3")], redactor({ K: "s3cr3t-value" }))).toBe("tail s3cr3");
  });

  it("returns nothing for empty output", () => {
    const stream = redactor({ K: "s3cr3t-value" }).createStream();
    expect(stream.push(Buffer.alloc(0))).toBeUndefined();
    expect(stream.end()).toBeUndefined();
  });
});
