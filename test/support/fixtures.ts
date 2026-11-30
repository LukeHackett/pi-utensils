import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach } from "vitest";

const FIXTURES_ROOT = resolve(import.meta.dirname, "..", "fixtures");

/** Absolute path of a committed fixture. Treat it as read-only: copy it before running code on it. */
export function fixturePath(...segments: string[]): string {
  return join(FIXTURES_ROOT, ...segments);
}

/**
 * Registers temp-directory helpers for a test file. Every directory is removed after each test, so
 * extension code that writes (such as staging) never touches the committed fixtures.
 */
export function useTempDirs() {
  const created: string[] = [];

  afterEach(async () => {
    await Promise.all(created.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function makeTempDir(prefix = "pi-utensils-test-"): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), prefix));
    created.push(dir);
    return dir;
  }

  /** Copies a fixture folder into a fresh temp directory and returns the copy's path. */
  async function copyFixture(...segments: string[]): Promise<string> {
    const dir = await makeTempDir();
    await cp(fixturePath(...segments), dir, { recursive: true });
    return dir;
  }

  return { makeTempDir, copyFixture };
}
