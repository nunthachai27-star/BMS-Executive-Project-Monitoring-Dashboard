import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { routeDecision } from "@/lib/routeDecision";

// Edge-safe instance (no Prisma): only reads the JWT.
const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { nextUrl } = req;
  const d = routeDecision(nextUrl.pathname, !!req.auth, nextUrl.searchParams);
  return d === "next" ? NextResponse.next() : NextResponse.redirect(new URL(d, nextUrl));
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
