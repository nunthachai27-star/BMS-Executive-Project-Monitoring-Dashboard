import { describe, it, expect, beforeEach, afterAll } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { checkPassword, dummyHash } from "@/lib/credentials";
import { resetDb } from "./setup";

beforeEach(async () => {
  await resetDb(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
});

async function timed(fn: () => Promise<unknown>) {
  const t = performance.now();
  await fn();
  return performance.now() - t;
}

describe("checkPassword timing", () => {
  it("dummy hash is a real cost-12 bcrypt hash", () => {
    expect(bcrypt.getRounds(dummyHash())).toBe(12);
  });

  it("unknown username does real bcrypt work, like a wrong password", async () => {
    await prisma.user.create({
      data: {
        username: "real",
        passwordHash: await bcrypt.hash("right-password", 12),
        displayName: "r",
        role: "MANAGER",
      },
    });
    dummyHash(); // warm lazy init
    const unknown = await timed(() => checkPassword("nobody", "whatever"));
    const wrong = await timed(() => checkPassword("real", "wrong-password"));
    expect(unknown).toBeGreaterThan(50);
    expect(wrong).toBeGreaterThan(50);
    expect(await checkPassword("real", "right-password")).not.toBeNull();
  });
});
