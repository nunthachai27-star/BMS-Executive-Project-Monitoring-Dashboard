import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));

import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { createToken, verifyToken, revokeToken } from "@/lib/tokens";
import { requireUser, requireRole, HttpError } from "@/lib/session";
import { resetDb, TEST_DATABASE_URL } from "./setup";

async function mkUser(username = "mgr", role: "MANAGER" | "ADMIN" = "MANAGER", active = true) {
  return prisma.user.create({
    data: { username, passwordHash: "x", displayName: username, role, active },
  });
}

beforeEach(async () => {
  await resetDb(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("test DB wiring", () => {
  it("prisma singleton points at the test database", () => {
    expect(process.env.DATABASE_URL).toBe(TEST_DATABASE_URL);
  });
});

describe("tokens", () => {
  it("creates a bmsp_ token and stores only its hash", async () => {
    const u = await mkUser();
    const { id, token } = await createToken(u.id, "laptop");
    expect(token.startsWith("bmsp_")).toBe(true);
    const row = await prisma.apiToken.findUniqueOrThrow({ where: { id } });
    expect(row.tokenHash).not.toBe(token);
    expect(row.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(row.label).toBe("laptop");
  });

  it("verifies, updates lastUsedAt, rejects revoked / inactive / random", async () => {
    const u = await mkUser();
    const { id, token } = await createToken(u.id, "t");
    const v = await verifyToken(token);
    expect(v).toEqual({ id: u.id, username: "mgr", role: "MANAGER", departmentId: null });
    await new Promise((r) => setTimeout(r, 100));
    expect((await prisma.apiToken.findUniqueOrThrow({ where: { id } })).lastUsedAt).not.toBeNull();

    expect(await verifyToken("bmsp_notarealtoken")).toBeNull();
    expect(await verifyToken("random")).toBeNull();

    expect(await revokeToken(u.id, id)).toBe(true);
    expect(await verifyToken(token)).toBeNull();
  });

  it("revokeToken only works for the owner", async () => {
    const a = await mkUser("a");
    const b = await mkUser("b");
    const { id, token } = await createToken(a.id, "t");
    expect(await revokeToken(b.id, id)).toBe(false);
    expect(await verifyToken(token)).not.toBeNull();
  });

  it("rejects tokens of inactive users", async () => {
    const u = await mkUser("gone", "MANAGER", false);
    const { token } = await createToken(u.id, "t");
    expect(await verifyToken(token)).toBeNull();
  });
});

describe("requireUser / requireRole (bearer)", () => {
  it("accepts a valid bearer token", async () => {
    const u = await mkUser();
    const { token } = await createToken(u.id, "t");
    const req = new Request("http://x/api", { headers: { authorization: `Bearer ${token}` } });
    expect(await requireUser(req)).toEqual({
      id: u.id,
      username: "mgr",
      role: "MANAGER",
      departmentId: null,
      via: "token",
    });
  });

  it("rejects a bad bearer token with 401", async () => {
    const req = new Request("http://x/api", { headers: { authorization: "Bearer bmsp_bad" } });
    await expect(requireUser(req)).rejects.toMatchObject({ status: 401 });
    await expect(requireUser(req)).rejects.toBeInstanceOf(HttpError);
  });

  it("requireRole throws 403 for a wrong role", () => {
    const m = { id: 1, username: "m", role: "MANAGER" as const, departmentId: null };
    expect(() => requireRole(m, "ADMIN")).toThrowError(HttpError);
    try {
      requireRole(m, "ADMIN");
    } catch (e) {
      expect((e as HttpError).status).toBe(403);
    }
    expect(() => requireRole(m, "ADMIN", "MANAGER")).not.toThrow();
  });
});
