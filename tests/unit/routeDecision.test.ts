import { describe, it, expect } from "vitest";
import { routeDecision } from "@/lib/routeDecision";

const q = (s = "") => new URLSearchParams(s);

describe("routeDecision", () => {
  it("/login logged in -> /", () => expect(routeDecision("/login", true, q())).toBe("/"));
  it("/login?expired=1 logged in -> next", () => expect(routeDecision("/login", true, q("expired=1"))).toBe("next"));
  it("/login logged out -> next", () => expect(routeDecision("/login", false, q())).toBe("next"));
  it("/logout always next", () => {
    expect(routeDecision("/logout", true, q())).toBe("next");
    expect(routeDecision("/logout", false, q())).toBe("next");
  });
  it("page logged out -> /login", () => expect(routeDecision("/profile", false, q())).toBe("/login"));
  it("page logged in -> next", () => expect(routeDecision("/profile", true, q())).toBe("next"));
  it("api -> next", () => expect(routeDecision("/api/x", false, q())).toBe("next"));
});
