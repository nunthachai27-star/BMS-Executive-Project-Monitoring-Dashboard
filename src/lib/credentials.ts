import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { prisma } from "./prisma";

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
