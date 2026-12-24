import { describe, expect, it } from "vitest";
import { parseDotenv } from "./dotenv.ts";
import { deleteVar, formatValue, hasKey, listKeys, setVar } from "./dotenv-edit.ts";

describe("formatValue", () => {
  it.each([
    ["simple", "abc123"],
    ["url", "https://host:8080/path/x"],
    ["token", "eyJ.abc-def_ghi=="],
    ["empty", ""],
  ])("leaves %s values bare", (_name, value) => {
    expect(formatValue(value)).toBe(value);
  });

  it.each([
    "has space",
    " leading",
    "trailing ",
    "with # hash",
    'say "hi"',
    "it's",
    "back\\slash",
    "cost $5",
    "tab\there",
    "line1\nline2",
    "a\u2028b\u2029c",
    "cr\r\nlf",
    "tick ✓ key 🔑",
    "\\n literal",
    '"starts with quote',
    "'starts with single",
  ])("round-trips %j through the parser", (value) => {
    const text = `KEY=${formatValue(value)}\nNEXT=1\n`;
    const { vars, errors } = parseDotenv(text);
    expect(errors).toEqual([]);
    expect(vars.get("KEY")).toBe(value);
    expect(vars.get("NEXT")).toBe("1");
  });
});

describe("listKeys and hasKey", () => {
  const text = "# c\nA=1\nexport B=2\nA=3\nbad line\nC='x\ny'\n";

  it("lists unique names in file order", () => {
    expect(listKeys(text)).toEqual(["A", "B", "C"]);
  });

  it("checks for a name", () => {
    expect(hasKey(text, "B")).toBe(true);
    expect(hasKey(text, "Z")).toBe(false);
  });
});

describe("setVar", () => {
  it("creates the content for an empty file", () => {
    expect(setVar("", "A", "1")).toEqual({ text: "A=1\n", replaced: false });
  });

  it("appends, keeping everything else", () => {
    const text = "# note\n\nA=1\n";
    expect(setVar(text, "B", "two words")).toEqual({
      text: '# note\n\nA=1\nB="two words"\n',
      replaced: false,
    });
  });

  it("adds a missing final newline before appending", () => {
    expect(setVar("A=1", "B", "2").text).toBe("A=1\nB=2\n");
  });

  it("replaces in place, leaving comments and neighbours alone", () => {
    const text = "# top\nA=1\n# between\nB=2\n";
    expect(setVar(text, "A", "9")).toEqual({
      text: "# top\nA=9\n# between\nB=2\n",
      replaced: true,
    });
  });

  it("keeps the export prefix", () => {
    expect(setVar("export A=1\nB=2\n", "A", "9").text).toBe("export A=9\nB=2\n");
  });

  it("replaces a multi-line value completely", () => {
    const text = 'A=1\nKEY="line1\nline2\nline3"\nB=2\n';
    expect(setVar(text, "KEY", "short").text).toBe("A=1\nKEY=short\nB=2\n");
  });

  it("replaces only the last of duplicate definitions", () => {
    expect(setVar("A=1\nA=2\n", "A", "3").text).toBe("A=1\nA=3\n");
  });

  it("keeps CRLF line endings", () => {
    expect(setVar("A=1\r\nB=2\r\n", "A", "9").text).toBe("A=9\r\nB=2\r\n");
    expect(setVar("A=1\r\n", "C", "3").text).toBe("A=1\r\nC=3\r\n");
  });

  it("does not touch a name that only appears inside a comment or a longer name", () => {
    const text = "# A=1\nAB=2\n";
    expect(setVar(text, "A", "5")).toEqual({ text: "# A=1\nAB=2\nA=5\n", replaced: false });
  });

  it("writes values that read back unchanged", () => {
    for (const value of ['p@ss "w0rd" #1', "multi\nline", "$HOME"]) {
      const { text } = setVar("A=1\n", "SECRET", value);
      expect(parseDotenv(text).vars.get("SECRET")).toBe(value);
      expect(parseDotenv(text).vars.get("A")).toBe("1");
    }
  });
});

describe("deleteVar", () => {
  it("removes the line and leaves the rest", () => {
    expect(deleteVar("# c\nA=1\nB=2\n", "A")).toEqual({ text: "# c\nB=2\n", removed: 1 });
  });

  it("removes every definition of a duplicated name", () => {
    expect(deleteVar("A=1\nB=2\nA=3\n", "A")).toEqual({ text: "B=2\n", removed: 2 });
  });

  it("removes a multi-line value completely", () => {
    expect(deleteVar('A=1\nKEY="x\ny"\nB=2\n', "KEY").text).toBe("A=1\nB=2\n");
  });

  it("removes an exported definition", () => {
    expect(deleteVar("export A=1\nB=2\n", "A").text).toBe("B=2\n");
  });

  it("returns the text unchanged when the name is absent", () => {
    const text = "A=1\n";
    expect(deleteVar(text, "Z")).toEqual({ text, removed: 0 });
  });

  it("keeps CRLF line endings", () => {
    expect(deleteVar("A=1\r\nB=2\r\n", "A").text).toBe("B=2\r\n");
  });

  it("keeps a leading byte order mark and the indentation of the replaced line", () => {
    expect(setVar("\uFEFFA=1\nB=2\n", "A", "9").text).toBe("\uFEFFA=9\nB=2\n");
    expect(setVar("  A=1\n\texport B=2\n", "A", "9").text).toBe("  A=9\n\texport B=2\n");
    expect(setVar("  A=1\n\texport B=2\n", "B", "9").text).toBe("  A=1\n\texport B=9\n");
  });
});

describe("deleteVar byte order mark", () => {
  it("keeps a leading byte order mark", () => {
    expect(deleteVar("\uFEFFA=1\nB=2\n", "B").text).toBe("\uFEFFA=1\n");
    expect(deleteVar("\uFEFFA=1\nB=2\n", "A").text).toBe("\uFEFFB=2\n");
  });
});
