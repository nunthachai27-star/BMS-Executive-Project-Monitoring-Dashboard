import { describe, it, expect, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));

import { requireUser } from "@/lib/session";
import { auth } from "@/auth";

describe("requireUser (session path)", () => {
  it("throws 401 with no credentials", async () => {
    await expect(requireUser(new Request("http://x/api"))).rejects.toMatchObject({ status: 401 });
  });

  it("uses the NextAuth session when no bearer header", async () => {
    (auth as any).mockResolvedValueOnce({
      user: { id: "7", name: "boss", role: "EXEC", departmentId: 3 },
    });
    expect(await requireUser(new Request("http://x/api"))).toEqual({
      id: 7,
      username: "boss",
      role: "EXEC",
      departmentId: 3,
    });
  });
});
