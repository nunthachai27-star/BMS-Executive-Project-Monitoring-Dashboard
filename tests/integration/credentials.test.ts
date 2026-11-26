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

describe("authenticateLogin rate limit", () => {
  it("limits per lower-cased username, generic null, and success clears", async () => {
    const { authenticateLogin, LOGIN_USER_MAX } = await import("@/lib/credentials");
    const { clearAttempts } = await import("@/lib/rateLimit");
    await prisma.user.create({
      data: { username: "Rl-User", passwordHash: await bcrypt.hash("right-password", 12), displayName: "r", role: "MANAGER" },
    });
    clearAttempts("login:user:rl-user");
    for (let i = 0; i < LOGIN_USER_MAX; i++) expect(await authenticateLogin("RL-user", "nope-nope")).toBeNull();
    // locked: even the right password is refused, indistinguishable from a wrong one
    expect(await authenticateLogin("rl-user", "right-password")).toBeNull();
    clearAttempts("login:user:rl-user");
    expect(await authenticateLogin("Rl-User", "right-password")).not.toBeNull();
    // success cleared the counter
    for (let i = 0; i < LOGIN_USER_MAX - 1; i++) await authenticateLogin("rl-user", "bad-bad-bad");
    expect(await authenticateLogin("Rl-User", "right-password")).not.toBeNull();
  }, 60000);

  it("limits per IP across usernames", async () => {
    const { authenticateLogin, LOGIN_IP_MAX, clientIp } = await import("@/lib/credentials");
    const { clearAttempts } = await import("@/lib/rateLimit");
    clearAttempts("login:ip:9.9.9.9");
    for (let i = 0; i < LOGIN_IP_MAX; i++) await authenticateLogin(`u${i}`, "x", "9.9.9.9");
    await prisma.user.create({
      data: { username: "ipuser", passwordHash: await bcrypt.hash("right-password", 12), displayName: "r", role: "MANAGER" },
    });
    expect(await authenticateLogin("ipuser", "right-password", "9.9.9.9")).toBeNull();
    expect(await authenticateLogin("ipuser", "right-password", "8.8.8.8")).not.toBeNull();
    expect(clientIp({ headers: new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }) })).toBe("1.2.3.4");
    expect(clientIp(undefined)).toBeNull();
  }, 120000);
});
