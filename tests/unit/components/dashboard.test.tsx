// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { WeekView, WorkRow } from "@/server/weekView";
import { HealthKpiCards } from "@/components/HealthKpiCards";
import { WorkstreamTable } from "@/components/WorkstreamTable";
import { TopActionsTable } from "@/components/TopActionsTable";
import { DecisionsPanel } from "@/components/DecisionsPanel";
import { DeptSummary } from "@/components/DeptSummary";
import { emptyKind, OverviewContent } from "@/components/OverviewContent";

afterEach(cleanup);

function row(p: Partial<WorkRow>): WorkRow {
  return {
    workId: "HF-X", title: "งาน X", department: { id: 1, name: "ฝ่าย A" }, manager: { id: 1, name: "สมชาย" },
    ownerName: "สมหญิง", reportId: 1, reportWeek: "2026-W48", submittedThisWeek: true, status: "IN_PROGRESS",
    bucket: "IN_PROGRESS", risk: "LOW", decisionRequired: false, progress: 50, dueDate: "2026-12-20",
    impact: null, nextAction: null, problem: "", workstream: "Product", health: "ON_TRACK", blockedIssues: 0, ...p,
  };
}

const empty: WeekView = {
  week: "2026-W48", label: "สัปดาห์ที่ 48 / 2569", range: { start: "2026-11-23", end: "2026-11-29" }, lastUpdated: null,
  kpi: { total: 0, inProgress: 0, done: 0, notStarted: 0, late: 0, highRisk: 0, decisionRequired: 0, managersNotSubmitted: 0, worksNotSubmitted: 0 },
  donut: { NOT_STARTED: 0, IN_PROGRESS: 0, WAITING_DECISION: 0, DONE: 0, LATE: 0 },
  byDepartment: [], riskCounts: { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 }, attention: [], managers: [], works: [],
  health: { total: 0, done: 0, onTrack: 0, atRisk: 0, blocked: 0, notStarted: 0 }, byWorkstream: [], decisions: [],
};

const decision = { workId: "HF-ATLAS-RAM", title: "Atlas RAM", id: "D1", topic: "อนุมัติงบ", options: "", owner: "MD", due: "2026-11-20", overdue: true };

describe("dashboard components", () => {
  it("HealthKpiCards shows count and percent of total", () => {
    render(<HealthKpiCards health={{ total: 38, done: 12, onTrack: 14, atRisk: 8, blocked: 4, notStarted: 0 }} />);
    expect(screen.getByText("38")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getByText("(31.6%)")).toBeTruthy();
    expect(screen.getByText("(36.8%)")).toBeTruthy();
    expect(screen.getByText("(21.1%)")).toBeTruthy();
    expect(screen.getByText("(10.5%)")).toBeTruthy();
  });

  it("HealthKpiCards shows the not-started count so the cards add up", () => {
    render(<HealthKpiCards health={{ total: 41, done: 12, onTrack: 14, atRisk: 8, blocked: 4, notStarted: 3 }} />);
    expect(screen.getByText("ยังไม่เริ่ม 3 งาน")).toBeTruthy();
  });

  it("WorkstreamTable renders a row per workstream with avg progress", () => {
    render(
      <WorkstreamTable
        rows={[
          { name: "Product", total: 3, avgProgress: 85, done: 1, normal: 1, risk: 1, late: 0 },
          { name: "Sales", total: 2, avgProgress: 20.5, done: 0, normal: 1, risk: 0, late: 1 },
        ]}
      />,
    );
    expect(screen.getAllByTestId("ws-row")).toHaveLength(2);
    expect(screen.getByText("85%")).toBeTruthy();
    expect(screen.getByText("20.5%")).toBeTruthy();
  });

  it("TopActionsTable sorts by due date and formats Thai dates (DONE pre-filtered by OverviewContent)", () => {
    const works = [
      row({ workId: "HF-B", dueDate: "2026-12-20", title: "ปลาย" }),
      row({ workId: "HF-D", dueDate: "2026-11-01", status: "DONE", bucket: "DONE", health: "DONE" }),
      row({ workId: "HF-A", dueDate: "2026-11-30", title: "ต้น", health: "AT_RISK" }),
    ];
    render(<OverviewContent view={{ ...empty, works }} />);
    const rows = screen.getAllByTestId("action-row");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("HF-A")).toBeTruthy();
    expect(within(rows[1]).getByText("20 ธ.ค. 69")).toBeTruthy();
    expect(screen.queryByText("HF-D")).toBeNull();
    expect(rows[0].querySelector("a")?.getAttribute("href")).toBe("/works/HF-A");
  });

  it("TopActionsTable shows 10 rows and a toggle for the rest", () => {
    const works = Array.from({ length: 12 }, (_, i) => row({ workId: `HF-${String(i).padStart(2, "0")}`, dueDate: `2026-12-${String(i + 1).padStart(2, "0")}` }));
    render(<TopActionsTable works={works} />);
    expect(screen.getAllByTestId("action-row")).toHaveLength(10);
    const t = screen.getByText("ดูทั้งหมด");
    expect(t.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getAllByRole("progressbar")[0].getAttribute("aria-label")).toMatch(/ความคืบหน้า/);
  });

  it("DecisionsPanel heading count and link", () => {
    render(<DecisionsPanel decisions={[decision]} />);
    expect(screen.getByText(/\(1 เรื่อง\)/)).toBeTruthy();
    expect(screen.getByText("พิจารณา").closest("a")?.getAttribute("href")).toBe("/works/HF-ATLAS-RAM#decisions");
  });

  it("DeptSummary shows Thai department status", () => {
    render(
      <DeptSummary
        rows={[{ id: 1, name: "ฝ่าย A", total: 2, inProgress: 1, notStarted: 0, highRisk: 1, late: 1, done: 0, status: "URGENT" }]}
      />,
    );
    expect(screen.getByText("ต้องเร่งรัด")).toBeTruthy();
  });

  it("empty WeekView shows the empty state", () => {
    render(<OverviewContent view={empty} />);
    expect(screen.getByText(/ยังไม่มีรายงาน/)).toBeTruthy();
    expect(screen.getByText(/ส่งรายงาน/).closest("a")?.getAttribute("href")).toBe("/submit");
  });

  it("filter with no matches shows the no-match message and clear link", () => {
    render(<OverviewContent view={empty} filtered unfilteredTotal={5} clearHref="/?week=2026-W48" />);
    expect(screen.getByText(/ไม่พบงานตามตัวกรองที่เลือก/)).toBeTruthy();
    expect(screen.getByText("ล้างตัวกรอง").closest("a")?.getAttribute("href")).toBe("/?week=2026-W48");
    expect(screen.queryByText(/ยังไม่มีรายงาน/)).toBeNull();
  });

  it("emptyKind: empty week beats filter", () => {
    expect(emptyKind(0, 0, true)).toBe("empty");
    expect(emptyKind(0, 0, false)).toBe("empty");
    expect(emptyKind(5, 0, true)).toBe("nomatch");
    expect(emptyKind(5, 2, true)).toBe("none");
  });

  it("filtered view with an empty week shows the empty state", () => {
    render(<OverviewContent view={empty} filtered unfilteredTotal={0} />);
    expect(screen.getByText(/ยังไม่มีรายงาน/)).toBeTruthy();
  });
});
