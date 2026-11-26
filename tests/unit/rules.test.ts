import { describe, expect, it } from "vitest";
import {
  DEPT_STATUS_LABEL_TH, RISK_COLOR, STATUS_LABEL_TH, decisionRequired, departmentStatus, displayRisk, displayStatus, kpiBucket, workHealth, HEALTH_LABEL,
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
  it("workHealth", () => {
    const h = (o: Partial<Parameters<typeof workHealth>[0]> = {}) =>
      workHealth({ bucket: "IN_PROGRESS", status: "IN_PROGRESS", risk: "LOW", blockedIssues: 0, ...o });
    expect(h({ bucket: "EXCLUDED", status: "CANCELLED", blockedIssues: 2 })).toBe("EXCLUDED");
    expect(h({ bucket: "DONE", status: "DONE", risk: "CRITICAL", blockedIssues: 1 })).toBe("DONE");
    expect(h({ blockedIssues: 1 })).toBe("BLOCKED");
    expect(h({ status: "WAITING_INFO", bucket: "IN_PROGRESS" })).toBe("BLOCKED");
    expect(h({ bucket: "LATE", status: "LATE", blockedIssues: 1 })).toBe("BLOCKED");
    expect(h({ risk: "HIGH" })).toBe("AT_RISK");
    expect(h({ risk: "CRITICAL" })).toBe("AT_RISK");
    expect(h({ bucket: "LATE", status: "LATE" })).toBe("AT_RISK");
    expect(h({ bucket: "WAITING_DECISION", status: "WAITING_DECISION" })).toBe("AT_RISK");
    expect(h({ bucket: "NOT_STARTED", status: "NOT_STARTED", risk: "HIGH" })).toBe("AT_RISK");
    expect(h({ bucket: "NOT_STARTED", status: "NOT_STARTED" })).toBe("NOT_STARTED");
    expect(h()).toBe("ON_TRACK");
    expect(h({ risk: "MEDIUM" })).toBe("ON_TRACK");
    expect(HEALTH_LABEL).toEqual({
      DONE: "Done", ON_TRACK: "On Track", AT_RISK: "At Risk", BLOCKED: "Blocked", NOT_STARTED: "Not Started", EXCLUDED: "ยกเลิก",
    });
  });
});

import { healthFromParsed, maxOpenImpact } from "@/lib/rules";
import type { ParsedReport } from "@/lib/progress-format";

describe("healthFromParsed / maxOpenImpact", () => {
  const base = (over: Partial<ParsedReport["meta"]>, issues: unknown[]) =>
    ({ meta: { status: "IN_PROGRESS", risk: "HIGH", dueDate: "2026-12-31", ...over }, issues }) as unknown as ParsedReport;
  it("HIGH risk + BLOCKED issue -> BLOCKED", () => {
    const p = base({}, [{ impact: "LOW", status: "BLOCKED" }]);
    expect(healthFromParsed(p, "2026-11-26")).toBe("BLOCKED");
  });
  it("HIGH risk alone -> AT_RISK; done -> DONE; late -> AT_RISK", () => {
    expect(healthFromParsed(base({}, []), "2026-11-26")).toBe("AT_RISK");
    expect(healthFromParsed(base({ status: "DONE" }, []), "2026-11-26")).toBe("DONE");
    expect(healthFromParsed(base({ risk: "LOW", dueDate: "2026-11-01" }, []), "2026-11-26")).toBe("AT_RISK");
  });
  it("maxOpenImpact ignores resolved", () => {
    expect(maxOpenImpact([{ impact: "CRITICAL", status: "RESOLVED" }, { impact: "MEDIUM", status: "OPEN" }])).toBe("MEDIUM");
    expect(maxOpenImpact([])).toBeNull();
  });
});
