/** Pure middleware decision: 'next' to continue, or a redirect target path. */
export function routeDecision(path: string, isLoggedIn: boolean, searchParams: URLSearchParams): "next" | string {
  // API routes authenticate themselves (session or bearer token) via requireUser.
  if (path.startsWith("/api")) return "next";
  // /logout clears the cookie; it must always be reachable.
  if (path === "/logout") return "next";
  if (path === "/login") {
    // `expired` means the cookie was just cleared or is stale: never bounce back to the app.
    return isLoggedIn && !searchParams.has("expired") ? "/" : "next";
  }
  return isLoggedIn ? "next" : "/login";
}
