import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "extensions/**/*.test.ts",
      "lib/**/*.test.ts",
      "skills/**/*.test.ts",
      "test/**/*.test.ts",
    ],
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      // `json-summary` and `json` are read by davelosert/vitest-coverage-report-action.
      reporter: ["text", "json-summary", "json"],
      reportOnFailure: true,
      include: ["extensions/**/*.ts", "lib/**/*.ts", "skills/**/*.ts"],
      exclude: ["**/*.test.ts"],
      // The report action parses these as text, so keep them inline in this file.
      thresholds: {
        lines: 80,
        branches: 80,
        functions: 80,
        statements: 80,
      },
    },
  },
});
