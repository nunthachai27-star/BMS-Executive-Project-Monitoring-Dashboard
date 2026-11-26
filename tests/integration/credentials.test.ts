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

describe("authenticateLogin (ruling R14: delay, never lock)", () => {
  const mkUser = async (name: string) =>
    prisma.user.create({
      data: { username: name, passwordHash: await bcrypt.hash("right-password", 12), displayName: "r", role: "MANAGER" },
    });
  const fakeSleep = () => {
    const delays: number[] = [];
    return { delays, sleep: async (ms: number) => void delays.push(ms) };
  };

  it("loginDelayMs formula: 0 for first 5 failures, then 250, 500 ... capped at 5000", async () => {
    const { loginDelayMs } = await import("@/lib/credentials");
    expect([0, 1, 4].map(loginDelayMs)).toEqual([0, 0, 0]);
    expect([5, 6, 7, 8, 9, 10, 50].map(loginDelayMs)).toEqual([250, 500, 1000, 2000, 4000, 5000, 5000]);
  });

  it("an attacker's 20 failures never lock the user: correct password still logs in (after the delay) and clears it", async () => {
    const { authenticateLogin } = await import("@/lib/credentials");
    await mkUser("Victim");
    const f = fakeSleep();
    for (let i = 0; i < 20; i++) expect(await authenticateLogin("VICTIM", "nope-nope", "1.1.1.1", f.sleep)).toBeNull();
    expect(f.delays.slice(0, 5)).toEqual([250, 500, 1000, 2000, 4000]); // none for the first 5 attempts
    expect(f.delays.length).toBe(15);
    const f2 = fakeSleep();
    expect(await authenticateLogin("Victim", "right-password", "2.2.2.2", f2.sleep)).not.toBeNull();
    expect(f2.delays).toEqual([5000]); // delayed, not refused
    const f3 = fakeSleep();
    expect(await authenticateLogin("Victim", "right-password", null, f3.sleep)).not.toBeNull();
    expect(f3.delays).toEqual([]); // counter was cleared
  }, 120000);

  it("per-IP hard limit applies only for a trusted IP; unknown IP has no per-IP limit", async () => {
    const { authenticateLogin, LOGIN_IP_MAX } = await import("@/lib/credentials");
    await mkUser("ipuser");
    const f = fakeSleep();
    for (let i = 0; i < LOGIN_IP_MAX; i++) await authenticateLogin(`u${i}`, "x", "9.9.9.9", f.sleep);
    expect(await authenticateLogin("ipuser", "right-password", "9.9.9.9", f.sleep)).toBeNull();
    expect(await authenticateLogin("ipuser", "right-password", "8.8.8.8", f.sleep)).not.toBeNull();
    // no ip (TRUST_PROXY off): many different usernames are never hard-denied
    for (let i = 0; i < LOGIN_IP_MAX + 5; i++) await authenticateLogin(`n${i}`, "x", null, f.sleep);
    expect(await authenticateLogin("ipuser", "right-password", null, f.sleep)).not.toBeNull();
  }, 180000);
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

describe("createLimiter stores", () => {
  it("never evicts live keys; refuses new keys when full; reclaims expired ones", async () => {
    const { createLimiter } = await import("@/lib/rateLimit");
    const l = createLimiter({ max: 2, windowMs: 1000, maxKeys: 3 });
    expect(l.record("a", 0) && l.record("b", 0) && l.record("c", 0)).toBe(true);
    expect(l.isFullFor("d", 500)).toBe(true);
    expect(l.record("d", 500)).toBe(false);
    expect(l.reserve("d", 500)).toBe(false);
    expect(l.count("a", 500)).toBe(1); // live entries untouched
    expect(l.size()).toBe(3);
    expect(l.record("d", 1500)).toBe(true); // a/b/c expired -> reclaimed
    expect(l.size()).toBe(1);
  });

  it("login store full of live keys: new username gets the max delay but a correct password still works", async () => {
    const { authenticateLogin, loginUserLimiter, LOGIN_MAX_DELAY_MS } = await import("@/lib/credentials");
    await prisma.user.create({
      data: { username: "fullstore", passwordHash: await bcrypt.hash("right-password", 12), displayName: "r", role: "MANAGER" },
    });
    for (let i = 0; i < 10_000; i++) loginUserLimiter.record(`filler:${i}`);
    const delays: number[] = [];
    const sleep = async (ms: number) => void delays.push(ms);
    expect(await authenticateLogin("fullstore", "right-password", null, sleep)).not.toBeNull();
    expect(delays).toEqual([LOGIN_MAX_DELAY_MS]);
    expect(loginUserLimiter.count("filler:0")).toBe(1);
    for (let i = 0; i < 10_000; i++) loginUserLimiter.clear(`filler:${i}`);
  }, 60000);

  it("login and password-change limiters are independent", async () => {
    const { loginUserLimiter } = await import("@/lib/credentials");
    const { reserveAttempt, clearAttempts, passwordChangeLimiter } = await import("@/lib/rateLimit");
    loginUserLimiter.record("login:shared");
    expect(passwordChangeLimiter.count("login:shared")).toBe(0);
    clearAttempts("pwchange:ind");
    for (let i = 0; i < 5; i++) expect(reserveAttempt("pwchange:ind")).toBe(true);
    expect(reserveAttempt("pwchange:ind")).toBe(false); // 5 / 15 min semantics kept
    expect(loginUserLimiter.count("pwchange:ind")).toBe(0);
    clearAttempts("pwchange:ind");
    loginUserLimiter.clear("login:shared");
  });
});
