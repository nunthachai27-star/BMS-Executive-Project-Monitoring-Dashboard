import { describe, it, expect } from "vitest";
import { canSubmit } from "@/server/permissions";

const work = { managerId: 1, departmentId: 10 };
const u = (role: "EXEC" | "MANAGER" | "ADMIN", id: number, departmentId: number | null) => ({ id, role, departmentId });

describe("canSubmit", () => {
  it("ADMIN always", () => {
    expect(canSubmit(u("ADMIN", 9, null), work, 10)).toBe(true);
    expect(canSubmit(u("ADMIN", 9, null), null, 10)).toBe(true);
  });
  it("EXEC never", () => {
    expect(canSubmit(u("EXEC", 1, 10), work, 10)).toBe(false);
    expect(canSubmit(u("EXEC", 1, 10), null, 10)).toBe(false);
  });
  it("existing work: manager of work, or same-department MANAGER", () => {
    expect(canSubmit(u("MANAGER", 1, 20), work, 20)).toBe(true);
    expect(canSubmit(u("MANAGER", 2, 10), work, 99)).toBe(true);
    expect(canSubmit(u("MANAGER", 2, 20), work, 10)).toBe(false);
    expect(canSubmit(u("MANAGER", 2, null), work, 10)).toBe(false);
  });
  it("new work: only MANAGER of the file department", () => {
    expect(canSubmit(u("MANAGER", 2, 10), null, 10)).toBe(true);
    expect(canSubmit(u("MANAGER", 2, 20), null, 10)).toBe(false);
    expect(canSubmit(u("MANAGER", 2, null), null, 10)).toBe(false);
  });
});
