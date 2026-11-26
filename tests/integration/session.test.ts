import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));

import { requireUser } from "@/lib/session";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { resetDb } from "./setup";

const req = () => new Request("http://x/api");
const mockSession = (id: string, role = "ADMIN") =>
  (auth as any).mockResolvedValueOnce({ user: { id, name: "stale", role, departmentId: 99, sessionVersion: 0 } });

beforeEach(async () => {
  await resetDb(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("requireUser (session path)", () => {
  it("throws 401 with no credentials", async () => {
    await expect(requireUser(req())).rejects.toMatchObject({ status: 401 });
  });

  it("returns DB values, not JWT claims", async () => {
    const u = await prisma.user.create({
      data: { username: "boss", passwordHash: "x", displayName: "b", role: "EXEC" },
    });
    mockSession(String(u.id), "ADMIN");
    expect(await requireUser(req())).toEqual({
      id: u.id,
      username: "boss",
      role: "EXEC",
      departmentId: null,
      via: "session",
    });
  });

  it("401 for an inactive user", async () => {
    const u = await prisma.user.create({
      data: { username: "off", passwordHash: "x", displayName: "o", role: "ADMIN", active: false },
    });
    mockSession(String(u.id));
    await expect(requireUser(req())).rejects.toMatchObject({ status: 401 });
  });

  it("401 for an unknown user id", async () => {
    mockSession("424242");
    await expect(requireUser(req())).rejects.toMatchObject({ status: 401 });
  });
});
