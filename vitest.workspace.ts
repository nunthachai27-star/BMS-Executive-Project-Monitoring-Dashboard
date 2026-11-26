import { defineWorkspace } from "vitest/config";
import { TEST_DATABASE_URL } from "./tests/integration/test-db-url";

export default defineWorkspace([
  {
    extends: "./vitest.config.ts",
    test: {
      name: "unit",
      include: ["tests/unit/**/*.test.{ts,tsx}"],
    },
  },
  {
    extends: "./vitest.config.ts",
    test: {
      name: "integration",
      include: ["tests/integration/**/*.test.ts"],
      globalSetup: ["tests/integration/setup.ts"],
      // forked workers must hit the test DB (src/lib/prisma.ts reads DATABASE_URL)
      env: { DATABASE_URL: TEST_DATABASE_URL },
      pool: "forks",
      poolOptions: { forks: { singleFork: true } },
      // singleFork already serialises test files
      // (fileParallelism is not a valid per-project option in vitest 2.1)
      testTimeout: 30000,
    },
  },
]);
