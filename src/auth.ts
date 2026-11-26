/* NextAuth v5, credentials only. Imports Prisma, so not edge-safe; middleware
 * builds its own instance from auth.config.ts. */
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { prisma } from "./lib/prisma";
import { authenticateLogin, clientIp } from "./lib/credentials";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Username & Password",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(creds, request) {
        const user = await authenticateLogin(
          String(creds?.username || ""),
          String(creds?.password || ""),
          clientIp(request),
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
          sessionVersion: user.sessionVersion,
        } as never;
      },
    }),
  ],
});
