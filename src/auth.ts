/* NextAuth v5, credentials only. Imports Prisma, so not edge-safe; middleware
 * builds its own instance from auth.config.ts. */
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { authConfig } from "./auth.config";
import { prisma } from "./lib/prisma";

async function checkPassword(username: string, password: string) {
  if (!username || !password) return null;
  const user = await prisma.user.findUnique({ where: { username } });
  // Compare even when the user is missing so timing does not reveal usernames.
  const hash =
    user?.passwordHash ?? "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv";
  const ok = await bcrypt.compare(password, hash);
  if (!ok || !user || !user.active) return null;
  return user;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Username & Password",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(creds) {
        const user = await checkPassword(
          String(creds?.username || ""),
          String(creds?.password || ""),
        );
        if (!user) return null;
        await prisma.user
          .update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
          .catch(() => {});
        return {
          id: String(user.id),
          name: user.username,
          role: user.role,
          departmentId: user.departmentId,
        } as never;
      },
    }),
  ],
});
