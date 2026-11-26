import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";

// Edge-safe instance (no Prisma): only reads the JWT.
const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { nextUrl } = req;
  const path = nextUrl.pathname;
  // API routes authenticate themselves (session or bearer token) via requireUser.
  if (path.startsWith("/api")) return NextResponse.next();
  const isLoggedIn = !!req.auth;
  if (path === "/login") {
    return isLoggedIn ? NextResponse.redirect(new URL("/", nextUrl)) : NextResponse.next();
  }
  if (!isLoggedIn) return NextResponse.redirect(new URL("/login", nextUrl));
  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
