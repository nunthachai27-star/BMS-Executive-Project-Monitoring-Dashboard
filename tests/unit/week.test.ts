import { describe, expect, it } from "vitest";
import { currentWeekKey, formatWeekThai, previousWeekKey, todayBangkok, weekKeyOf, weekRange } from "@/lib/week";

describe("week", () => {
  it("weekKeyOf", () => {
    expect(weekKeyOf("2026-11-26")).toBe("2026-W48");
    expect(weekKeyOf("2026-01-01")).toBe("2026-W01");
    expect(weekKeyOf("2027-01-01")).toBe("2026-W53");
  });
  it("weekRange", () => {
    expect(weekRange("2026-W48")).toEqual({ start: "2026-11-23", end: "2026-11-29" });
  });
  it("formatWeekThai", () => {
    expect(formatWeekThai("2026-W48")).toBe("สัปดาห์ที่ 48 / 2569");
  });
  it("previousWeekKey", () => {
    expect(previousWeekKey("2027-W01")).toBe("2026-W53");
    expect(previousWeekKey("2026-W48")).toBe("2026-W47");
  });
  it("current week uses Bangkok time", () => {
    expect(currentWeekKey(new Date("2026-11-29T17:30:00Z"))).toBe("2026-W49");
    expect(currentWeekKey(new Date("2026-11-29T16:30:00Z"))).toBe("2026-W48");
    expect(todayBangkok(new Date("2026-11-29T17:30:00Z"))).toBe("2026-11-30");
  });
});
