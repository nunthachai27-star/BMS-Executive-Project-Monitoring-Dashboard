/* Edge-safe half of the auth config (no Prisma) - used by middleware. */
import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  providers: [],
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        const u = user as { id?: string; role?: string; departmentId?: number | null };
        token.id = u.id;
        token.role = u.role;
        token.departmentId = u.departmentId ?? null;
      }
      return token;
    },
    session({ session, token }) {
      const s = session.user as unknown as Record<string, unknown>;
      s.id = token.id;
      s.role = token.role;
      s.departmentId = token.departmentId ?? null;
      return session;
    },
  },
} satisfies NextAuthConfig;
