import { describe, expect, it } from "vitest";
import { thaiDateRange, thaiDateTime, thaiShortDate } from "@/lib/thaiDate";

describe("thaiDate", () => {
  it("short date with BE 2-digit year", () => {
    expect(thaiShortDate("2026-12-20")).toBe("20 ธ.ค. 69");
    expect(thaiShortDate("2026-01-05")).toBe("5 ม.ค. 69");
  });
  it("range within a month and across months", () => {
    expect(thaiDateRange("2026-11-23", "2026-11-29")).toBe("23–29 พ.ย. 2569");
    expect(thaiDateRange("2026-11-30", "2026-12-06")).toBe("30 พ.ย. – 6 ธ.ค. 2569");
    expect(thaiDateRange("2026-12-28", "2027-01-03")).toBe("28 ธ.ค. 2569 – 3 ม.ค. 2570");
  });
  it("date time in Asia/Bangkok", () => {
    expect(thaiDateTime("2026-11-26T03:30:00.000Z")).toBe("26 พ.ย. 69 10:30");
    expect(thaiDateTime("2026-11-26T20:05:00.000Z")).toBe("27 พ.ย. 69 03:05");
  });
});
