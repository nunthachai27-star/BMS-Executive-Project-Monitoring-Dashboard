import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://bmsprog_test:bmsprog_test@127.0.0.1:5434/bmsprog_test";

// vitest globalSetup: push the schema to a fresh test database.
export default function setup() {
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  execSync("npx prisma db push --force-reset --skip-generate", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
  });
}

// Truncate every table between tests.
export async function resetDb(client?: PrismaClient) {
  const db =
    client ?? new PrismaClient({ datasources: { db: { url: TEST_DATABASE_URL } } });
  try {
    await db.$executeRawUnsafe(
      `TRUNCATE TABLE "Report","ApiToken","Work","User","Department" RESTART IDENTITY CASCADE`,
    );
  } finally {
    if (!client) await db.$disconnect();
  }
}
