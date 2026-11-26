import { describe, expect, it } from "vitest";
import {
  DEPT_STATUS_LABEL_TH, RISK_COLOR, STATUS_LABEL_TH, decisionRequired, departmentStatus, displayRisk, displayStatus, kpiBucket,
} from "@/lib/rules";

const w = (o: Partial<Parameters<typeof departmentStatus>[0][number]> = {}) => ({
  risk: "LOW" as const, status: "IN_PROGRESS" as const, decisionRequired: false, submittedThisWeek: true, ...o,
});

describe("rules", () => {
  it("displayStatus", () => {
    expect(displayStatus("IN_PROGRESS", "2026-12-20", "2026-12-21")).toBe("LATE");
    expect(displayStatus("DONE", "2026-12-20", "2026-12-21")).toBe("DONE");
    expect(displayStatus("CANCELLED", "2026-12-20", "2026-12-21")).toBe("CANCELLED");
    expect(displayStatus("IN_PROGRESS", "2026-12-20", "2026-12-20")).toBe("IN_PROGRESS");
  });
  it("displayRisk", () => {
    expect(displayRisk("MEDIUM", "HIGH")).toBe("HIGH");
    expect(displayRisk("CRITICAL", "LOW")).toBe("CRITICAL");
    expect(displayRisk("LOW", null)).toBe("LOW");
  });
  it("decisionRequired", () => {
    expect(decisionRequired("WAITING_DECISION", 0)).toBe(true);
    expect(decisionRequired("IN_PROGRESS", 2)).toBe(true);
    expect(decisionRequired("IN_PROGRESS", 0)).toBe(false);
  });
  it("kpiBucket", () => {
    expect(kpiBucket("WAITING_INFO")).toBe("IN_PROGRESS");
    expect(kpiBucket("IN_REVIEW")).toBe("IN_PROGRESS");
    expect(kpiBucket("CANCELLED")).toBe("EXCLUDED");
    expect(kpiBucket("LATE")).toBe("LATE");
    expect(kpiBucket("WAITING_DECISION")).toBe("WAITING_DECISION");
  });
  it("departmentStatus", () => {
    expect(departmentStatus([w({ status: "LATE" })])).toBe("URGENT");
    expect(departmentStatus([w({ risk: "CRITICAL" })])).toBe("URGENT");
    expect(departmentStatus([w({ risk: "HIGH" })])).toBe("FOLLOW_UP");
    expect(departmentStatus([w({ decisionRequired: true })])).toBe("FOLLOW_UP");
    expect(departmentStatus([w({ submittedThisWeek: false })])).toBe("WATCH");
    expect(departmentStatus([w({ risk: "MEDIUM" })])).toBe("WATCH");
    expect(departmentStatus([w()])).toBe("NORMAL");
  });
  it("labels and colours", () => {
    expect(STATUS_LABEL_TH.LATE).toBe("ล่าช้า");
    expect(DEPT_STATUS_LABEL_TH.URGENT).toBe("ต้องเร่งรัด");
    expect(RISK_COLOR.CRITICAL).toBe("#dc2626");
  });
});
