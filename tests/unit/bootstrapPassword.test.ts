import { describe, expect, it } from "vitest";
import { validateAdminPassword } from "@/lib/bootstrapPassword";

describe("validateAdminPassword", () => {
  it("refuses placeholder values", () => {
    expect(validateAdminPassword("change-me-please")).toMatch(/ค่าตัวอย่าง/);
    expect(validateAdminPassword("Change-Me-123456")).toMatch(/ค่าตัวอย่าง/);
  });
  it("applies min length and 72 byte rules", () => {
    expect(validateAdminPassword("short")).toMatch(/8/);
    expect(validateAdminPassword("ก".repeat(25))).toMatch(/72/);
  });
  it("accepts a real password", () => {
    expect(validateAdminPassword("S0me-long-secret!")).toBeNull();
  });
});
