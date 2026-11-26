import type { Issue, ParsedReport, Severity, WorkStatus } from "@/lib/progress-format";

export type DisplayStatus = WorkStatus | "LATE";
export type KpiBucket = "NOT_STARTED" | "IN_PROGRESS" | "WAITING_DECISION" | "DONE" | "LATE" | "EXCLUDED";
export type DeptStatus = "URGENT" | "FOLLOW_UP" | "WATCH" | "NORMAL";

const SEVERITY_RANK: Record<Severity, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };

/** Highest impact among unresolved issues, or null when there are none. */
export function maxOpenImpact(issues: Pick<Issue, "impact" | "status">[]): Severity | null {
  let max: Severity | null = null;
  for (const i of issues) {
    if (i.status === "RESOLVED") continue;
    if (max === null || SEVERITY_RANK[i.impact] > SEVERITY_RANK[max]) max = i.impact;
  }
  return max;
}

export function displayStatus(status: WorkStatus, dueDate: string, today: string): DisplayStatus {
  if (status !== "DONE" && status !== "CANCELLED" && today > dueDate) return "LATE";
  return status;
}

export function displayRisk(risk: Severity, maxOpenIssueImpact: Severity | null): Severity {
  if (!maxOpenIssueImpact) return risk;
  return SEVERITY_RANK[maxOpenIssueImpact] > SEVERITY_RANK[risk] ? maxOpenIssueImpact : risk;
}

export function decisionRequired(status: WorkStatus, decisionPending: number): boolean {
  return status === "WAITING_DECISION" || decisionPending > 0;
}

export function kpiBucket(s: DisplayStatus): KpiBucket {
  switch (s) {
    case "NOT_STARTED":
    case "DONE":
    case "LATE":
    case "WAITING_DECISION":
      return s;
    case "CANCELLED":
      return "EXCLUDED";
    default:
      return "IN_PROGRESS";
  }
}

export type Health = "DONE" | "ON_TRACK" | "AT_RISK" | "BLOCKED" | "NOT_STARTED" | "EXCLUDED";

export function workHealth(r: { bucket: KpiBucket; status: DisplayStatus; risk: Severity; blockedIssues: number }): Health {
  if (r.bucket === "EXCLUDED") return "EXCLUDED";
  if (r.bucket === "DONE") return "DONE";
  if (r.blockedIssues > 0 || r.status === "WAITING_INFO") return "BLOCKED";
  if (r.risk === "HIGH" || r.risk === "CRITICAL" || r.status === "LATE" || r.status === "WAITING_DECISION") return "AT_RISK";
  if (r.bucket === "NOT_STARTED") return "NOT_STARTED";
  return "ON_TRACK";
}

export const HEALTH_LABEL: Record<Health, string> = {
  DONE: "Done",
  ON_TRACK: "On Track",
  AT_RISK: "At Risk",
  BLOCKED: "Blocked",
  NOT_STARTED: "Not Started",
  EXCLUDED: "ยกเลิก",
};

export function departmentStatus(
  works: { risk: Severity; status: DisplayStatus; decisionRequired: boolean; submittedThisWeek: boolean }[],
): DeptStatus {
  if (works.some((w) => w.risk === "CRITICAL" || w.status === "LATE")) return "URGENT";
  if (works.some((w) => w.risk === "HIGH" || w.decisionRequired)) return "FOLLOW_UP";
  if (works.some((w) => w.risk === "MEDIUM" || !w.submittedThisWeek)) return "WATCH";
  return "NORMAL";
}

export const STATUS_LABEL_TH: Record<DisplayStatus, string> = {
  NOT_STARTED: "ยังไม่ได้ทำ",
  IN_PROGRESS: "กำลังดำเนินการ",
  IN_REVIEW: "รอตรวจสอบ",
  WAITING_INFO: "รอข้อมูล",
  WAITING_DECISION: "รอผู้บริหารตัดสินใจ",
  DONE: "เสร็จแล้ว",
  CANCELLED: "ยกเลิก",
  LATE: "ล่าช้า",
};

export const DEPT_STATUS_LABEL_TH: Record<DeptStatus, string> = {
  URGENT: "ต้องเร่งรัด",
  FOLLOW_UP: "ต้องติดตาม",
  WATCH: "เฝ้าระวัง",
  NORMAL: "ปกติ",
};

// Hex values from "BMS Executive Dashboard.dc.html"
export const RISK_COLOR: Record<Severity, string> = {
  CRITICAL: "#dc2626",
  HIGH: "#ea580c",
  MEDIUM: "#ca8a04",
  LOW: "#16a34a",
};
export const NOT_STARTED_COLOR = "#94a3b8";

/** Health of any parsed report (e.g. an older version), using the same rules as the dashboard rows. */
export function healthFromParsed(p: ParsedReport, today: string): Health {
  const status = displayStatus(p.meta.status, p.meta.dueDate, today);
  return workHealth({
    bucket: kpiBucket(status),
    status,
    risk: displayRisk(p.meta.risk, maxOpenImpact(p.issues)),
    blockedIssues: p.issues.filter((i) => i.status === "BLOCKED").length,
  });
}
