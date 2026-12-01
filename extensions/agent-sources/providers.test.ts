import { describe, expect, it } from "vitest";
import { isProviderId, PROVIDER_IDS, PROVIDERS } from "./providers.ts";

describe("providers", () => {
  it("supports github, opencode and devin, in that order", () => {
    expect(PROVIDER_IDS).toEqual(["github", "opencode", "devin"]);
  });

  it("uses each provider's key as its id", () => {
    for (const [key, provider] of Object.entries(PROVIDERS)) {
      expect(provider.id).toBe(key);
    }
  });

  it("only knows the current Devin folders, not the legacy Windsurf ones", () => {
    const folders = Object.values(PROVIDERS).flatMap((provider) => [
      provider.skillsDir,
      provider.prompts.dir,
    ]);

    expect(folders.filter((folder) => folder.includes("windsurf"))).toEqual([]);
    expect(PROVIDERS.devin.skillsDir).toBe(".devin/skills");
    expect(PROVIDERS.devin.prompts.dir).toBe(".devin/workflows");
  });

  it("only loads .prompt.md files for github prompts", () => {
    expect(PROVIDERS.github.prompts.suffix).toBe(".prompt.md");
  });

  it("recognises provider ids and rejects other names", () => {
    expect(isProviderId("github")).toBe(true);
    expect(isProviderId("windsurf")).toBe(false);
    expect(isProviderId("constructor")).toBe(false);
  });
});
