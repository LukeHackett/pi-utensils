import { describe, expect, it } from "vitest";
import { parseDotenv } from "./dotenv.ts";

describe("parseDotenv", () => {
  it("parses plain, exported and spaced assignments", () => {
    const { vars, errors } = parseDotenv("A=1\nexport B=two\nC = three\n");
    expect(Object.fromEntries(vars)).toEqual({ A: "1", B: "two", C: "three" });
    expect(errors).toEqual([]);
  });

  it("skips blank lines and comments and strips inline comments", () => {
    const { vars } = parseDotenv("# comment\n\nA=1 # trailing\nB=x#y\n");
    expect(Object.fromEntries(vars)).toEqual({ A: "1", B: "x#y" });
  });

  it("handles CRLF line endings and a BOM", () => {
    const { vars } = parseDotenv("\uFEFFA=1\r\nB=2\r\n");
    expect(Object.fromEntries(vars)).toEqual({ A: "1", B: "2" });
  });

  it("unescapes double-quoted values and keeps single-quoted values literal", () => {
    const { vars } = parseDotenv(String.raw`A="a\nb\t\"c\"\\ \$"
B='a\nb'`);
    expect(vars.get("A")).toBe('a\nb\t"c"\\ $');
    expect(vars.get("B")).toBe(String.raw`a\nb`);
  });

  it("keeps a comment after a closing quote out of the value", () => {
    expect(parseDotenv('A="x" # note').vars.get("A")).toBe("x");
    expect(parseDotenv("A='x' # note").vars.get("A")).toBe("x");
  });

  it("reads quoted values that span lines", () => {
    const text = 'KEY="-----BEGIN-----\nabc\n-----END-----"\nNEXT=1\n';
    const { vars, errors } = parseDotenv(text);
    expect(vars.get("KEY")).toBe("-----BEGIN-----\nabc\n-----END-----");
    expect(vars.get("NEXT")).toBe("1");
    expect(errors).toEqual([]);
  });

  it("reads single-quoted values that span lines", () => {
    expect(parseDotenv("A='one\ntwo'\n").vars.get("A")).toBe("one\ntwo");
  });

  it("reports an unterminated quote on its first line and keeps later lines", () => {
    const { vars, errors } = parseDotenv('A="oops\nB=2');
    expect(errors).toEqual([{ line: 1, message: "unterminated double quote" }]);
    expect(vars.get("B")).toBe("2");
  });

  it("reports an unterminated single quote", () => {
    expect(parseDotenv("A='oops").errors).toEqual([
      { line: 1, message: "unterminated single quote" },
    ]);
  });

  it("rejects text after a closing quote", () => {
    expect(parseDotenv('A="x" y').errors).toEqual([
      { line: 1, message: "unexpected text after closing quote" },
    ]);
  });

  it("reports malformed lines, bad names and reserved names without echoing values", () => {
    const { vars, errors } = parseDotenv("nonsense\n1BAD=secret\nA-B=secret\nPI_X=secret\n");
    expect(vars.size).toBe(0);
    expect(errors).toEqual([
      { line: 1, message: "expected KEY=value" },
      { line: 2, message: "invalid variable name" },
      { line: 3, message: "invalid variable name" },
      { line: 4, message: "names starting with PI_ are reserved" },
    ]);
    expect(JSON.stringify(errors)).not.toContain("secret");
  });

  it("lets a later duplicate win", () => {
    expect(parseDotenv("A=1\nA=2").vars.get("A")).toBe("2");
  });

  it("accepts an empty value", () => {
    expect(parseDotenv("A=").vars.get("A")).toBe("");
  });

  it("skips the lines of a quoted value whose name is rejected", () => {
    const text =
      "1BAD=\"-----BEGIN\nabc==\nOTHER=leak\n-----END\"\nGOOD=1\nPI_X='a\nB=2'\nAFTER=2\n";
    const { vars, errors } = parseDotenv(text);
    expect([...vars.keys()]).toEqual(["GOOD", "AFTER"]);
    expect(errors).toEqual([
      { line: 1, message: "invalid variable name" },
      { line: 6, message: "names starting with PI_ are reserved" },
    ]);
  });

  it("accepts values that contain U+2028 and U+2029", () => {
    const { vars, errors } = parseDotenv('A=x\u2028y\nB="p\u2029q"\n');
    expect(errors).toEqual([]);
    expect(vars.get("A")).toBe("x\u2028y");
    expect(vars.get("B")).toBe("p\u2029q");
  });
});
