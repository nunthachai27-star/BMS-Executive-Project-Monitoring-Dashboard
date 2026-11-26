// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { PhaseResult } from "@/lib/progress-format/phases";
import { MilestoneStepper } from "@/components/MilestoneStepper";
import { FeatureTable } from "@/components/FeatureTable";
import { TestingCard } from "@/components/TestingCard";
import { PhaseTimeline } from "@/components/PhaseTimeline";
import { ReadinessCard } from "@/components/ReadinessCard";
import { SubmissionGrid } from "@/components/SubmissionGrid";
import { timelineLayout } from "@/lib/timeline";

afterEach(cleanup);

function phase(p: Partial<PhaseResult>): PhaseResult {
  return {
    name: "Development", weight: 25, declared: null, total: 4, done: 2, computed: 50, selfAssessed: false,
    start: null, end: null, modules: [], line: 1, ...p,
  };
}

describe("detail components", () => {
  it("MilestoneStepper marks first <100 phase as current and tags self-assessed", () => {
    render(
      <MilestoneStepper
        phases={[
          phase({ name: "Requirement", computed: 100 }),
          phase({ name: "Development", computed: 80 }),
          phase({ name: "UAT", computed: 20, selfAssessed: true }),
        ]}
      />,
    );
    expect(screen.getByText("Requirement").closest("li")!.getAttribute("data-state")).toBe("done");
    expect(screen.getByText("Development").closest("li")!.getAttribute("data-state")).toBe("current");
    expect(screen.getByText("UAT").closest("li")!.getAttribute("data-state")).toBe("later");
    expect(screen.getAllByText("ประเมินเอง")).toHaveLength(1);
  });

  it("FeatureTable renders module rows with status label", () => {
    render(
      <FeatureTable
        phases={[
          phase({
            modules: [
              { name: "F01 Home Visit Map", total: 10, done: 9, status: "ON_TRACK", statusExplicit: false },
              { name: "F02 Alert Engine", total: 10, done: 6, status: "AT_RISK", statusExplicit: true },
              { name: null, total: 3, done: 1, status: "IN_PROGRESS", statusExplicit: false },
            ],
          }),
        ]}
      />,
    );
    expect(screen.getAllByTestId("feature-row")).toHaveLength(2);
    const row = screen.getByText("F02 Alert Engine").closest("tr")!;
    expect(row.textContent).toContain("At Risk");
    expect(row.textContent).toContain("60%");
  });

  it("TestingCard shows 52.5% main and 84% secondary for 80/42/8/30", () => {
    render(
      <TestingCard
        testing={{ total: 80, passed: 42, failed: 8, pending: 30, passRate: 84, passRateOfTotal: 52.5, executedRate: 62.5, notes: [] }}
      />,
    );
    expect(screen.getByText("52.5%")).toBeTruthy();
    expect(screen.getByText("Test Pass Rate")).toBeTruthy();
    expect(screen.getByText(/ผ่านจากที่ทดสอบแล้ว 84%/)).toBeTruthy();
    expect(screen.getByText(/ทดสอบแล้ว 62.5%/)).toBeTruthy();
  });

  it("PhaseTimeline shows hint without dates, one bar per dated phase otherwise", () => {
    const { unmount } = render(<PhaseTimeline phases={[phase({})]} dueDate="2026-12-15" today="2026-11-26" />);
    expect(screen.getByText(/เพิ่มคอลัมน์ Start\/End/)).toBeTruthy();
    expect(screen.queryAllByTestId("gantt-bar")).toHaveLength(0);
    unmount();
    render(
      <PhaseTimeline
        phases={[
          phase({ name: "A", start: "2026-11-01", end: "2026-11-20" }),
          phase({ name: "B", start: "2026-11-15", end: "2026-12-10" }),
          phase({ name: "C" }),
        ]}
        dueDate="2026-12-15"
        today="2026-11-26"
      />,
    );
    expect(screen.getAllByTestId("gantt-bar")).toHaveLength(2);
    expect(screen.getByText("ไม่ได้ระบุช่วงเวลา")).toBeTruthy();
  });

  it("timelineLayout positions bars, today and release", () => {
    const l = timelineLayout(
      [phase({ name: "A", start: "2026-11-01", end: "2026-11-10", computed: 40 })],
      "2026-11-20",
      "2026-11-11",
    )!;
    expect(l.bars).toHaveLength(1);
    expect(l.bars[0].leftPct).toBe(0);
    expect(l.bars[0].widthPct).toBe(50); // 10 of 20 days
    expect(l.bars[0].progress).toBe(40);
    expect(l.todayPct).toBe(50);
    expect(l.releasePct).toBeCloseTo(97.5, 5);
    expect(l.months).toHaveLength(1);
    expect(timelineLayout([phase({})], "2026-11-20", "2026-11-11")).toBeNull();
  });

  it("ReadinessCard shows 25% for 3/12", () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ text: `item ${i}`, done: i < 3, line: i }));
    render(<ReadinessCard readiness={{ items, percent: 25 }} />);
    expect(screen.getByText("25%")).toBeTruthy();
  });

  it("SubmissionGrid renders ✘ for MISSING", () => {
    render(
      <SubmissionGrid
        weeks={["2026-W47", "2026-W48"]}
        rows={[{ workId: "HF-X", title: "งาน X", manager: "m", cells: { "2026-W47": "SUBMITTED", "2026-W48": "MISSING" } }]}
      />,
    );
    expect(screen.getByText("✘")).toBeTruthy();
    expect(screen.getByText("✔")).toBeTruthy();
    expect(screen.getByText("งาน X").closest("a")!.getAttribute("href")).toBe("/works/HF-X");
  });

  it("timelineLayout keeps due date inside range and clamps", () => {
    const early = timelineLayout([phase({ name: "A", start: "2026-11-10", end: "2026-11-19" })], "2026-11-01", "2026-11-05")!;
    expect(early.start).toBe("2026-11-01");
    expect(early.releasePct).toBeGreaterThanOrEqual(0);
    expect(early.bars[0].leftPct).toBeGreaterThan(0);
    const far = timelineLayout([phase({ name: "A", start: "2026-11-01", end: "2026-11-10" })], "2026-11-30", "2026-11-05")!;
    expect(far.releasePct).toBeLessThanOrEqual(100);
    expect(far.releasePct).toBeGreaterThan(95);
    for (const m of far.months) expect(m.leftPct + m.widthPct).toBeLessThanOrEqual(100.0001);
  });

  it("rings show em dash when value is null", () => {
    const { unmount } = render(
      <TestingCard testing={{ total: 0, passed: 0, failed: 0, pending: 0, passRate: null, passRateOfTotal: null, executedRate: null, notes: [] }} />,
    );
    expect(screen.getByText("—", { selector: "strong" })).toBeTruthy();
    expect(screen.queryByText("0%")).toBeNull();
    unmount();
    render(<ReadinessCard readiness={{ items: [], percent: null }} />);
    expect(screen.getByText("—", { selector: "strong" })).toBeTruthy();
  });
});
