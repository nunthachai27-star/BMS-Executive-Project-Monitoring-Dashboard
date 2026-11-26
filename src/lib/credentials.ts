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

export const LOGIN_USER_MAX = 10;
export const LOGIN_IP_MAX = 30;

/** First hop of x-forwarded-for, else x-real-ip; null when unknown. */
export function clientIp(req?: { headers?: { get(name: string): string | null } } | null): string | null {
  const h = req?.headers;
  if (!h) return null;
  const xff = h.get("x-forwarded-for");
  const ip = (xff ? xff.split(",")[0] : h.get("x-real-ip"))?.trim();
  return ip ? ip.slice(0, 64) : null;
}

/**
 * Login check with rate limiting: per lower-cased username (10 / 15 min) and, when known, per IP
 * (30 / 15 min). A limited attempt returns null exactly like a wrong password (no enumeration).
 * Slots are reserved synchronously, before any await.
 */
export async function authenticateLogin(username: string, password: string, ip: string | null = null) {
  const userKey = `login:user:${username.trim().toLowerCase().slice(0, 100)}`;
  const ipKey = ip ? `login:ip:${ip}` : null;
  if (ipKey && !reserveAttempt(ipKey, Date.now(), LOGIN_IP_MAX)) return null;
  if (!reserveAttempt(userKey, Date.now(), LOGIN_USER_MAX)) return null;
  const user = await checkPassword(username, password);
  if (user) clearAttempts(userKey);
  return user;
}
