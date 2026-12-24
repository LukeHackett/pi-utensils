import { type BashOperations, createLocalBashOperations } from "@earendil-works/pi-coding-agent";
import type { EnvState } from "./state.ts";

/**
 * Wraps pi's local shell backend: injects the loaded variables into the child's environment and
 * redacts secret values from the output stream before pi sees it (so truncation temp files stay clean).
 * State is read per call, so `/env reload` takes effect immediately.
 */
export function createEnvOperations(
  state: EnvState,
  local: BashOperations = createLocalBashOperations(),
): BashOperations {
  return {
    async exec(command, cwd, options) {
      const env =
        state.vars.size > 0
          ? { ...(options.env ?? process.env), ...Object.fromEntries(state.vars) }
          : options.env;
      if (!state.redactor.active) {
        return local.exec(command, cwd, { ...options, env });
      }
      const stream = state.redactor.createStream();
      try {
        return await local.exec(command, cwd, {
          ...options,
          env,
          onData: (data) => {
            const out = stream.push(data);
            if (out) {
              options.onData(out);
            }
          },
        });
      } finally {
        const tail = stream.end();
        if (tail) {
          options.onData(tail);
        }
      }
    },
  };
}
