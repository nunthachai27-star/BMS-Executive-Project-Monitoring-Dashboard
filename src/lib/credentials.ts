import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { prisma } from "./prisma";
import { createLimiter } from "./rateLimit";

let DUMMY: string | undefined;
/** A real bcrypt hash (cost 12) so unknown usernames cost the same as wrong passwords. */
export function dummyHash(): string {
  return (DUMMY ??= bcrypt.hashSync(randomBytes(16).toString("hex"), 12));
}

export async function checkPassword(username: string, password: string) {
  if (!username || !password) return null;
  const user = await prisma.user.findUnique({ where: { username } });
  // Compare even when the user is missing so timing does not reveal usernames.
  const ok = await bcrypt.compare(password, user?.passwordHash ?? dummyHash());
  if (!ok || !user || !user.active) return null;
  return user;
}

const WINDOW_MS = 15 * 60 * 1000;
/** Failures per username before delays start (no hard lock: a correct password always works). */
export const LOGIN_FREE_FAILURES = 5;
export const LOGIN_MAX_DELAY_MS = 5000;
/** Hard per-IP limit, applied only when the IP is trusted (TRUST_PROXY=1). */
export const LOGIN_IP_MAX = 50;

// Separate stores for login (independent of the password-change limiter in rateLimit.ts).
export const loginUserLimiter = createLimiter({ max: Infinity, windowMs: WINDOW_MS, maxKeys: 10_000 });
export const loginIpLimiter = createLimiter({ max: LOGIN_IP_MAX, windowMs: WINDOW_MS, maxKeys: 10_000 });

/** 0 for the first 5 failures, then 250 ms, 500 ms, ... capped at 5 s. */
export function loginDelayMs(failures: number): number {
  if (failures < LOGIN_FREE_FAILURES) return 0;
  return Math.min(LOGIN_MAX_DELAY_MS, 250 * 2 ** Math.min(failures - LOGIN_FREE_FAILURES, 10));
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Client IP for rate limiting. X-Forwarded-For is only honoured when TRUST_PROXY=1 (we run
 * behind our own reverse proxy), and then the RIGHT-most entry is used: it is the one our
 * proxy appended; anything to its left is client-controlled. Otherwise returns null.
 */
export function clientIp(
  req?: { headers?: { get(name: string): string | null } } | null,
  env: Record<string, string | undefined> = process.env,
): string | null {
  if (env.TRUST_PROXY !== "1") return null;
  const xff = req?.headers?.get("x-forwarded-for");
  if (!xff) return null;
  const parts = xff.split(",");
  const ip = parts[parts.length - 1].trim();
  return ip ? ip.slice(0, 64) : null;
}

/**
 * Login check (ruling R14). There is NO hard deny keyed on the username (anyone could lock a victim
 * out): recent failures for the username only add an escalating delay before the password is
 * checked, and a correct password always succeeds (after the delay) and clears the counter. With
 * bcrypt cost 12 this bounds online guessing. A hard per-IP limit applies only for a trusted IP;
 * a limited attempt returns null exactly like a wrong password. Attempts are recorded
 * synchronously before any await so concurrent requests cannot skip the delay. If the store is
 * full of live usernames a new username is treated as having the maximum delay.
 */
export async function authenticateLogin(
  username: string,
  password: string,
  ip: string | null = null,
  sleep: (ms: number) => Promise<void> = realSleep,
) {
  const name = `login:${username.trim().toLowerCase().slice(0, 100)}`;
  if (ip && !loginIpLimiter.reserve(`ip:${ip}`)) return null;
  const failures = loginUserLimiter.isFullFor(name) ? Infinity : loginUserLimiter.count(name);
  loginUserLimiter.record(name);
  const delay = failures === Infinity ? LOGIN_MAX_DELAY_MS : loginDelayMs(failures);
  if (delay > 0) await sleep(delay);
  const user = await checkPassword(username, password);
  if (user) {
    loginUserLimiter.clear(name);
    if (ip) loginIpLimiter.release(`ip:${ip}`);
  }
  return user;
}
