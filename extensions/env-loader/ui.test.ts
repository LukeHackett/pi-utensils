import { homedir } from "node:os";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { describe, expect, it } from "vitest";
import { Redactor } from "./redactor.ts";
import { EnvState } from "./state.ts";
import { expiryMessage, formatList, formatRelative, painterFor } from "./ui.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const now = Date.UTC(2030, 0, 10, 12, 0);

describe("formatRelative", () => {
  it.each([
    [now + 30_000, "in under a minute"],
    [now - 30_000, "just now"],
    [now + 5 * MIN, "in 5m"],
    [now + 2 * HOUR + 3 * MIN, "in 2h 3m"],
    [now + 2 * DAY + 3 * MIN, "in 2d 0h 3m"],
    [now - (DAY + HOUR + MIN), "1d 1h 1m ago"],
  ])("formats %d", (ms, expected) => {
    expect(formatRelative(ms, now)).toBe(expected);
  });
});

describe("painterFor", () => {
  it("is the identity without a UI", () => {
    expect(painterFor({ hasUI: false } as ExtensionContext)("error", "x")).toBe("x");
  });

  it("uses the theme with a UI", () => {
    const ctx = { hasUI: true, ui: { theme: { fg: (c: string, t: string) => `<${c}>${t}` } } };
    expect(painterFor(ctx as unknown as ExtensionContext)("warning", "x")).toBe("<warning>x");
  });
});

function stateWith(entries: EnvState["entries"], overrides: Partial<EnvState> = {}): EnvState {
  const state = new EnvState();
  state.kind = "ok";
  state.entries = entries;
  state.config.path = `${homedir()}/.pi/agent/env`;
  state.redactor = new Redactor(new Map());
  return Object.assign(state, overrides);
}

describe("expiryMessage", () => {
  it("is undefined when nothing is near expiry", () => {
    expect(expiryMessage(stateWith([{ key: "A", mode: "exposed" }]), now)).toBeUndefined();
  });

  it("describes expired and expiring tokens and applies colours", () => {
    const state = stateWith([
      { key: "OLD", mode: "redacted", expiresAt: now - HOUR },
      { key: "SOON", mode: "redacted", expiresAt: now + HOUR },
    ]);
    const message = expiryMessage(state, now, (color, text) => `<${color}>${text}</${color}>`);
    expect(message).toContain("OLD <error>expired");
    expect(message).toContain("1h 0m ago");
    expect(message).toContain("SOON <warning>expires");
    expect(message).toContain("in 1h 0m");
  });
});

describe("formatList", () => {
  it("never prints values and shows the path with ~", () => {
    const state = stateWith([{ key: "TOKEN", mode: "redacted" }]);
    state.vars = new Map([["TOKEN", "hunter2-value"]]);
    const text = formatList(state, now);
    expect(text).toContain("Env file: ~/.pi/agent/env");
    expect(text).toContain("1 variable:");
    expect(text).toContain("TOKEN  redacted");
    expect(text).not.toContain("hunter2-value");
  });

  it("aligns names, labels short values and shows expiry", () => {
    const text = formatList(
      stateWith([
        { key: "A", mode: "short" },
        { key: "LONGER", mode: "exposed", expiresAt: now + DAY },
      ]),
      now,
    );
    expect(text).toContain("2 variables:");
    expect(text).toContain("  A       exposed (value too short to redact)");
    expect(text).toMatch(/LONGER {2}exposed {2}expires /);
  });

  it("says nothing is injected when loading failed, and lists warnings", () => {
    const text = formatList(stateWith([], { kind: "missing", warnings: ["no env file"] }), now);
    expect(text).toContain("Nothing is injected.");
    expect(text).toContain("Warnings:\n  - no env file");
  });

  it("says when no variables are defined and shows the load time", () => {
    const text = formatList(stateWith([], { loadedAt: new Date(now) }), now);
    expect(text).toContain("No variables defined.");
    expect(text).toContain("(loaded ");
  });
});
