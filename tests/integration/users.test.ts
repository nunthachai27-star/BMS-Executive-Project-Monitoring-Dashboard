import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { deactivateUser, setPassword } from "@/server/users";
import { resetDb } from "./setup";
import bcrypt from "bcryptjs";

beforeEach(async () => {
  await resetDb(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
});

async function seed() {
  const u = await prisma.user.create({ data: { username: "u1", passwordHash: "x", displayName: "u1", role: "MANAGER" } });
  await prisma.apiToken.create({ data: { userId: u.id, label: "t", tokenHash: "h1" } as never });
  return u;
}

describe("shared user helpers", () => {
  it("setPassword hashes, bumps sessionVersion and revokes active tokens", async () => {
    const u = await seed();
    await setPassword(u.id, "brand-new-pass");
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await bcrypt.compare("brand-new-pass", after.passwordHash)).toBe(true);
    expect(after.sessionVersion).toBe(u.sessionVersion + 1);
    expect(await prisma.apiToken.count({ where: { userId: u.id, revokedAt: null } })).toBe(0);
  });

  it("setPassword applies the shared rules (min length, 72 bytes)", async () => {
    const u = await seed();
    await expect(setPassword(u.id, "short")).rejects.toThrow();
    await expect(setPassword(u.id, "ก".repeat(25))).rejects.toThrow();
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.sessionVersion).toBe(u.sessionVersion);
  });

  it("deactivateUser deactivates, bumps sessionVersion and revokes tokens", async () => {
    const u = await seed();
    await deactivateUser(u.id);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.active).toBe(false);
    expect(after.sessionVersion).toBe(u.sessionVersion + 1);
    expect(await prisma.apiToken.count({ where: { userId: u.id, revokedAt: null } })).toBe(0);
  });
});
