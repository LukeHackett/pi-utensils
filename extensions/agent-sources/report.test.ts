import { afterEach, describe, expect, it, vi } from "vitest";
import { reportWarnings } from "./report.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("reportWarnings", () => {
  it("does nothing when there are no warnings", () => {
    const notify = vi.fn();
    const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    reportWarnings({ hasUI: true, ui: { notify } } as never, []);
    reportWarnings({ hasUI: false, ui: { notify } } as never, []);

    expect(notify).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it("sends every warning in one notification when there is a UI", () => {
    const notify = vi.fn();
    const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    reportWarnings({ hasUI: true, ui: { notify } } as never, ["first", "second"]);

    expect(notify).toHaveBeenCalledExactlyOnceWith("agent-sources:\n- first\n- second", "warning");
    expect(write).not.toHaveBeenCalled();
  });

  it("writes one stderr line per warning when there is no UI", () => {
    const notify = vi.fn();
    const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    reportWarnings({ hasUI: false, ui: { notify } } as never, ["first", "second"]);

    expect(notify).not.toHaveBeenCalled();
    expect(write.mock.calls.map(([line]) => line)).toEqual([
      "agent-sources: first\n",
      "agent-sources: second\n",
    ]);
  });
});
