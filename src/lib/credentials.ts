import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { prisma } from "./prisma";
import { clearAttempts, reserveAttempt } from "./rateLimit";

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

export const LOGIN_PAIR_MAX = 10; // username + ip
export const LOGIN_IP_MAX = 50; // spraying from one client
export const LOGIN_USER_MAX = 100; // distributed guessing against one username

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
 * Login check with rate limiting. No hard lock on the username alone (that would let anyone
 * lock a victim out): strict limit per username+IP pair, a per-IP cap against spraying and a
 * looser per-username cap against distributed guessing. A limited attempt returns null exactly
 * like a wrong password (no enumeration). Slots are reserved synchronously, before any await.
 * Without a trusted IP the per-IP cap is skipped (it would be one global bucket).
 */
export async function authenticateLogin(username: string, password: string, ip: string | null = null) {
  const name = username.trim().toLowerCase().slice(0, 100);
  const pairKey = `login:pair:${name}|${ip ?? "unknown"}`;
  const userKey = `login:user:${name}`;
  const now = Date.now();
  if (ip && !reserveAttempt(`login:ip:${ip}`, now, LOGIN_IP_MAX)) return null;
  if (!reserveAttempt(pairKey, now, LOGIN_PAIR_MAX)) return null;
  if (!reserveAttempt(userKey, now, LOGIN_USER_MAX)) return null;
  const user = await checkPassword(username, password);
  if (user) clearAttempts(pairKey);
  return user;
}
