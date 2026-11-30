// Runs in its own Node process (see test/discovery.test.ts). Pi loads extensions through jiti, which
// would otherwise make a second copy of every module inside the test process and corrupt coverage.
import { discoverAndLoadExtensions } from "@earendil-works/pi-coding-agent";

const [extensionsDir, scratchDir] = process.argv.slice(2);
if (!extensionsDir || !scratchDir) {
  throw new Error("usage: discover-extensions.ts <extensions dir> <scratch dir>");
}

const result = await discoverAndLoadExtensions([extensionsDir], scratchDir, scratchDir);

process.stdout.write(
  JSON.stringify({
    errors: result.errors,
    extensions: result.extensions.map((extension) => ({
      path: extension.path,
      events: [...extension.handlers.keys()],
    })),
  }),
);
