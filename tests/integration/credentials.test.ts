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
  const mkUser = async (name: string) =>
    prisma.user.create({
      data: { username: name, passwordHash: await bcrypt.hash("right-password", 12), displayName: "r", role: "MANAGER" },
    });

  it("limits per username+IP pair; attacker on IP A does not block IP B; success clears the pair", async () => {
    const { authenticateLogin, LOGIN_PAIR_MAX } = await import("@/lib/credentials");
    await mkUser("Rl-User");
    for (let i = 0; i < LOGIN_PAIR_MAX; i++) expect(await authenticateLogin("RL-user", "nope-nope", "1.1.1.1")).toBeNull();
    // pair locked (even the right password), indistinguishable from a wrong one
    expect(await authenticateLogin("rl-user", "right-password", "1.1.1.1")).toBeNull();
    // the real user from another IP still gets in
    expect(await authenticateLogin("Rl-User", "right-password", "2.2.2.2")).not.toBeNull();
    // success cleared that pair's counter
    for (let i = 0; i < LOGIN_PAIR_MAX - 1; i++) await authenticateLogin("rl-user", "bad-bad-bad", "2.2.2.2");
    expect(await authenticateLogin("Rl-User", "right-password", "2.2.2.2")).not.toBeNull();
  }, 120000);

  it("caps one IP spraying many usernames", async () => {
    const { authenticateLogin, LOGIN_IP_MAX } = await import("@/lib/credentials");
    await mkUser("ipuser");
    for (let i = 0; i < LOGIN_IP_MAX; i++) await authenticateLogin(`u${i}`, "x", "9.9.9.9");
    expect(await authenticateLogin("ipuser", "right-password", "9.9.9.9")).toBeNull();
    expect(await authenticateLogin("ipuser", "right-password", "8.8.8.8")).not.toBeNull();
  }, 120000);
});

describe("clientIp", () => {
  const req = { headers: new Headers({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" }) };
  it("ignores X-Forwarded-For unless TRUST_PROXY=1", async () => {
    const { clientIp } = await import("@/lib/credentials");
    expect(clientIp(req, {})).toBeNull();
    expect(clientIp(req, { TRUST_PROXY: "0" })).toBeNull();
  });
  it("uses the right-most entry when trusted", async () => {
    const { clientIp } = await import("@/lib/credentials");
    expect(clientIp(req, { TRUST_PROXY: "1" })).toBe("1.2.3.4");
    expect(clientIp(undefined, { TRUST_PROXY: "1" })).toBeNull();
  });
});

describe("rateLimit memory", () => {
  it("keeps the key map capped", async () => {
    const { reserveAttempt, trackedKeys, MAX_KEYS } = await import("@/lib/rateLimit");
    for (let i = 0; i < MAX_KEYS + 500; i++) reserveAttempt(`flood:${i}`);
    expect(trackedKeys()).toBeLessThanOrEqual(MAX_KEYS);
  });
});
