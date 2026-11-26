import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  {
    extends: "./vitest.config.ts",
    test: {
      name: "unit",
      include: ["tests/unit/**/*.test.ts"],
    },
  },
  {
    extends: "./vitest.config.ts",
    test: {
      name: "integration",
      include: ["tests/integration/**/*.test.ts"],
      globalSetup: ["tests/integration/setup.ts"],
      pool: "forks",
      poolOptions: { forks: { singleFork: true } },
      // singleFork already serialises test files
      // (fileParallelism is not a valid per-project option in vitest 2.1)
      testTimeout: 30000,
    },
  },
]);
