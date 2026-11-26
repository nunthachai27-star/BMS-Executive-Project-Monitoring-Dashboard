import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));

import { prisma } from "@/lib/prisma";
import { submitReport } from "@/server/ingest";
import { getWeekView, getWorkDetail, getSubmissionGrid } from "@/server/weekView";
import { createToken } from "@/lib/tokens";
import { GET as dashboardGET } from "@/app/api/dashboard/route";
import { GET as worksGET } from "@/app/api/works/route";
import { GET as workGET } from "@/app/api/works/[workId]/route";
import type { AuthUser } from "@/lib/session";
import { resetDb } from "./setup";
import { buildReport, seedOrg, type ReportSpec } from "./helpers";

type Org = Awaited<ReturnType<typeof seedOrg>>;
let org: Org;
const NOW_W49 = new Date("2026-12-02T05:00:00Z"); // 2026-W49 (Wed)
const D47 = "2026-11-19"; // W47
const D48 = "2026-11-26"; // W48

async function submit(
  user: AuthUser,
  s: Partial<ReportSpec> & Pick<ReportSpec, "workId" | "reportDate">,
  department = "Health Flow",
) {
  const spec: ReportSpec = { department, status: "IN_PROGRESS", risk: "LOW", dueDate: "2026-12-31", done: 1, total: 4, ...s };
  const r = await submitReport(buildReport(spec), user, { dryRun: false, now: new Date(`${s.reportDate}T05:00:00Z`) });
  expect(r.errors).toEqual([]);
  expect(r.accepted).toBe(true);
}

beforeEach(async () => {
  await resetDb(prisma);
  org = await seedOrg(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("health / workstream aggregation", () => {
  const NOW = new Date("2026-11-27T03:00:00Z"); // W48
  it("aggregates health, workstreams and decisions over counted rows", async () => {
    await submit(org.hf, { workId: "A-1", reportDate: D48, workstream: "Product Development", blockedIssue: true });
    await submit(org.hf, { workId: "A-2", reportDate: D48, workstream: "Product Development", status: "DONE", done: 4 });
    await submit(org.hf, { workId: "A-3", reportDate: D48, workstream: "Implementation", risk: "HIGH", done: 2 });
    await submit(org.hf, { workId: "A-4", reportDate: D48, status: "NOT_STARTED", done: 0 });
    await submit(org.hf, { workId: "A-5", reportDate: D48, status: "CANCELLED", workstream: "Marketing" });
    await submit(org.hf, { workId: "A-6", reportDate: D48, workstream: "Implementation", dueDate: "2026-11-01" });
    const v = await getWeekView("2026-W48", {}, NOW);
    const by = (id: string) => v.works.find((w) => w.workId === id)!;
    expect(by("A-1")).toMatchObject({ health: "BLOCKED", blockedIssues: 1, workstream: "Product Development" });
    expect(by("A-2").health).toBe("DONE");
    expect(by("A-3").health).toBe("AT_RISK");
    expect(by("A-4")).toMatchObject({ health: "NOT_STARTED", workstream: "อื่น ๆ" });
    expect(by("A-5").health).toBe("EXCLUDED");
    expect(by("A-6").health).toBe("AT_RISK");
    expect(v.kpi.total).toBe(5);
    expect(v.health).toEqual({ total: 5, done: 1, onTrack: 0, atRisk: 2, blocked: 1, notStarted: 1 });
    const h = v.health;
    expect(h.done + h.onTrack + h.atRisk + h.blocked + h.notStarted).toBe(h.total);
    expect(v.byWorkstream.reduce((a, w) => a + w.total, 0)).toBe(v.kpi.total);
    expect(v.byWorkstream.map((w) => w.name)).toEqual(["Implementation", "Product Development", "อื่น ๆ"]);
    const impl = v.byWorkstream[0];
    expect(impl).toMatchObject({ total: 2, done: 0, normal: 0, risk: 1, late: 1, avgProgress: 37.5 });
    expect(v.byWorkstream[1]).toMatchObject({ total: 2, done: 1, risk: 1, avgProgress: 62.5 });
    expect(v.byWorkstream[2]).toMatchObject({ total: 1, normal: 1 });
  });

  it("lists pending decisions, overdue first", async () => {
    await submit(org.hf, { workId: "A-1", reportDate: D48, decisions: [{ id: "DEC-002", status: "PENDING" }, { id: "DEC-003", status: "DECIDED" }] });
    const v = await getWeekView("2026-W48", {}, NOW);
    expect(v.decisions).toEqual([
      { workId: "A-1", title: "Work A-1", id: "DEC-002", topic: "Topic DEC-002", options: "A / B", owner: "PO", due: "2026-12-31", overdue: false },
    ]);
    const late = await getWeekView("2027-W01", {}, new Date("2027-01-05T03:00:00Z"));
    expect(late.decisions.map((d) => [d.id, d.overdue])).toEqual([["DEC-002", true]]);
  });

  it("filters by workstream", async () => {
    await submit(org.hf, { workId: "A-1", reportDate: D48, workstream: "Marketing" });
    await submit(org.hf, { workId: "A-2", reportDate: D48 });
    const m = await getWeekView("2026-W48", { workstream: "Marketing" }, NOW);
    expect(m.works.map((w) => w.workId)).toEqual(["A-1"]);
    const other = await getWeekView("2026-W48", { workstream: "อื่น ๆ" }, NOW);
    expect(other.works.map((w) => w.workId)).toEqual(["A-2"]);
    const res = await dashboardGET(new Request("http://x/api/dashboard?week=2026-W48&workstream=Marketing", { headers: { authorization: `Bearer ${(await createToken(org.exec.id, "t")).token}` } }));
    expect(res.status).toBe(200);
    expect((await res.json()).works).toHaveLength(1);
    const bad = await dashboardGET(new Request(`http://x/api/dashboard?workstream=${"x".repeat(101)}`, { headers: { authorization: `Bearer ${(await createToken(org.exec.id, "t2")).token}` } }));
    expect(bad.status).toBe(400);
  });

  it("detail carries new parsed fields", async () => {
    await submit(org.hf, { workId: "A-1", reportDate: D48 });
    const d = await getWorkDetail("A-1", NOW);
    expect(d!.latest.thisWeek).toEqual([]);
    expect(d!.work.health).toBe("ON_TRACK");
  });
});

describe("getWeekView", () => {
  it("carries forward last report", async () => {
    await submit(org.hf, { workId: "A-1", reportDate: D47 });
    const v = await getWeekView("2026-W48", {}, NOW_W49);
    expect(v.works).toHaveLength(1);
    expect(v.works[0].submittedThisWeek).toBe(false);
    expect(v.works[0].reportWeek).toBe("2026-W47");
    expect(v.kpi.worksNotSubmitted).toBe(1);
    expect(v.kpi.managersNotSubmitted).toBe(1);
    expect(v.managers[0].reportedAll).toBe(false);
    expect((await getWeekView("2026-W46", {}, NOW_W49)).works).toHaveLength(0);
  });

  it("closed work shown only in closing week", async () => {
    await submit(org.hf, { workId: "B-1", reportDate: D47, status: "DONE", done: 4 });
    const w47 = await getWeekView("2026-W47", {}, NOW_W49);
    expect(w47.kpi.done).toBe(1);
    expect(w47.kpi.managersNotSubmitted).toBe(0);
    const w48 = await getWeekView("2026-W48", {}, NOW_W49);
    expect(w48.works).toHaveLength(0);
    expect(w48.kpi.total).toBe(0);
  });

  it("cancelled excluded", async () => {
    await submit(org.hf, { workId: "C-1", reportDate: D48, status: "CANCELLED" });
    const v = await getWeekView("2026-W48", {}, NOW_W49);
    expect(v.kpi.total).toBe(0);
    expect(Object.values(v.donut).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it("late in past week view", async () => {
    await submit(org.hf, { workId: "D-1", reportDate: D47, dueDate: "2026-11-25" });
    await submit(org.hf, { workId: "D-1", reportDate: D48, dueDate: "2026-11-25" });
    const w48 = await getWeekView("2026-W48", {}, NOW_W49);
    expect(w48.works[0].status).toBe("LATE");
    expect(w48.donut.LATE).toBe(1);
    expect(w48.kpi.late).toBe(1);
    const w47 = await getWeekView("2026-W47", {}, NOW_W49);
    expect(w47.works[0].status).toBe("IN_PROGRESS");
    expect(w47.donut.LATE).toBe(0);
  });

  it("risk from open issue", async () => {
    await submit(org.hf, { workId: "E-1", reportDate: D48, risk: "LOW", issues: [{ id: "ISS-1", impact: "CRITICAL" }] });
    const v = await getWeekView("2026-W48", {}, NOW_W49);
    expect(v.works[0].risk).toBe("CRITICAL");
    expect(v.attention.map((w) => w.workId)).toEqual(["E-1"]);
    expect(v.byDepartment.find((d) => d.name === "Health Flow")!.status).toBe("URGENT");
    expect(v.riskCounts.CRITICAL).toBe(1);
    expect(v.kpi.highRisk).toBe(1);
  });

  it("decision required", async () => {
    await submit(org.hf, { workId: "F-1", reportDate: D48, decisions: [{ id: "DEC-1", status: "PENDING" }] });
    const v = await getWeekView("2026-W48", {}, NOW_W49);
    expect(v.kpi.decisionRequired).toBe(1);
    expect(v.works[0].decisionRequired).toBe(true);
    expect(v.byDepartment.find((d) => d.name === "Health Flow")!.status).toBe("FOLLOW_UP");
  });

  it("filters", async () => {
    await submit(org.hf, { workId: "H-1", reportDate: D48 });
    await submit(org.dev, { workId: "V-1", reportDate: D48, status: "NOT_STARTED" }, "BMS Development");
    await submit(org.dev, { workId: "V-2", reportDate: D48 }, "BMS Development");
    const all = await getWeekView("2026-W48", {}, NOW_W49);
    expect(all.kpi.total).toBe(3);
    const d = await getWeekView("2026-W48", { department: org.devDept.id }, NOW_W49);
    expect(d.works.map((w) => w.workId).sort()).toEqual(["V-1", "V-2"]);
    expect(d.kpi.total).toBe(2);
    expect(d.kpi.notStarted).toBe(1);
    const m = await getWeekView("2026-W48", { manager: org.hf.id }, NOW_W49);
    expect(m.works.map((w) => w.workId)).toEqual(["H-1"]);
    const s = await getWeekView("2026-W48", { status: "NOT_STARTED" }, NOW_W49);
    expect(s.works.map((w) => w.workId)).toEqual(["V-1"]);
    expect(s.kpi.total).toBe(1);
  });

  it("latest version wins", async () => {
    await submit(org.hf, { workId: "L-1", reportDate: D48, done: 2, total: 5 });
    await submit(org.hf, { workId: "L-1", reportDate: D48, done: 3, total: 5 });
    const v = await getWeekView("2026-W48", {}, NOW_W49);
    expect(v.works).toHaveLength(1);
    expect(v.works[0].progress).toBe(60);
    expect(v.lastUpdated).not.toBeNull();
  });

  it("row fields and attention order", async () => {
    await submit(org.hf, {
      workId: "R-1", reportDate: D48, risk: "HIGH", dueDate: "2026-12-10", problem: "Prob",
      nextActions: [{ text: "done one", done: true }, { text: "do this" }],
    });
    await submit(org.hf, { workId: "R-2", reportDate: D48, risk: "CRITICAL", dueDate: "2026-12-20" });
    const v = await getWeekView("2026-W48", {}, NOW_W49);
    expect(v.attention.map((w) => w.workId)).toEqual(["R-2", "R-1"]);
    const r1 = v.works.find((w) => w.workId === "R-1")!;
    expect(r1.nextAction).toBe("do this");
    expect(r1.problem).toBe("Prob");
    expect(r1.manager.name).toBe("mgr-hf");
    expect(r1.dueDate).toBe("2026-12-10");
    expect(v.range).toEqual({ start: "2026-11-23", end: "2026-11-29" });
  });
});

describe("getWorkDetail / getSubmissionGrid", () => {
  it("detail with history; null when missing", async () => {
    await submit(org.hf, { workId: "A-1", reportDate: D47 });
    await submit(org.hf, { workId: "A-1", reportDate: D48, done: 2 });
    const d = await getWorkDetail("A-1");
    expect(d!.history.map((h) => [h.week, h.version])).toEqual([["2026-W48", 1], ["2026-W47", 1]]);
    expect(d!.latest.meta.workId).toBe("A-1");
    expect(d!.work.progress).toBe(50);
    expect(await getWorkDetail("nope")).toBeNull();
  });

  it("submission grid", async () => {
    await submit(org.hf, { workId: "A-1", reportDate: D47 });
    const g = await getSubmissionGrid(["2026-W47", "2026-W48"], NOW_W49);
    expect(g).toHaveLength(1);
    expect(g[0].cells).toEqual({ "2026-W47": "SUBMITTED", "2026-W48": "MISSING" });
    const g2 = await getSubmissionGrid(["2026-W46", "2026-W47"], NOW_W49);
    expect(g2[0].cells).toEqual({ "2026-W46": "NOT_YET", "2026-W47": "SUBMITTED" });
  });

  it("grid CLOSED after done", async () => {
    await submit(org.hf, { workId: "B-1", reportDate: D47, status: "DONE", done: 4 });
    const g = await getSubmissionGrid(["2026-W47", "2026-W48"], NOW_W49);
    expect(g[0].cells).toEqual({ "2026-W47": "SUBMITTED", "2026-W48": "CLOSED" });
  });
});

describe("grid closure per week", () => {
  const D49 = "2026-12-02";
  it("reopened work is not CLOSED later; cancelled closes; future NOT_YET", async () => {
    await submit(org.hf, { workId: "B-1", reportDate: D47, status: "DONE", done: 4 });
    await submit(org.hf, { workId: "B-1", reportDate: D49 });
    await submit(org.hf, { workId: "C-1", reportDate: D47, status: "CANCELLED" });
    const now = new Date("2026-12-09T05:00:00Z"); // W50
    const g = await getSubmissionGrid(["2026-W47", "2026-W48", "2026-W49", "2026-W50", "2026-W51"], now);
    const b = g.find((r) => r.workId === "B-1")!.cells;
    expect(b).toEqual({ "2026-W47": "SUBMITTED", "2026-W48": "CLOSED", "2026-W49": "SUBMITTED", "2026-W50": "MISSING", "2026-W51": "NOT_YET" });
    const c = g.find((r) => r.workId === "C-1")!.cells;
    expect(c["2026-W48"]).toBe("CLOSED");
    expect(c["2026-W50"]).toBe("CLOSED");
  });
});

describe("reconciliation", () => {
  it("byDepartment totals equal kpi.total incl. deactivated department; DONE not in attention", async () => {
    await submit(org.hf, { workId: "H-1", reportDate: D48 });
    await submit(org.dev, { workId: "V-1", reportDate: D48, risk: "HIGH" }, "BMS Development");
    await submit(org.hf, { workId: "H-2", reportDate: D48, status: "DONE", done: 4, risk: "CRITICAL" });
    await prisma.department.update({ where: { id: org.devDept.id }, data: { active: false } });
    const v = await getWeekView("2026-W48", {}, NOW_W49);
    expect(v.byDepartment.reduce((a, d) => a + d.total, 0)).toBe(v.kpi.total);
    expect(v.byDepartment.map((d) => d.name)).toContain("BMS Development");
    expect(v.attention.map((w) => w.workId)).toEqual(["V-1"]);
    expect(v.kpi.highRisk).toBe(2);
  });
});

describe("read APIs", () => {
  it("bad encoding -> 404, status=EXCLUDED -> 400", async () => {
    const token = (await createToken(org.exec.id, "t")).token;
    const h = { authorization: `Bearer ${token}` };
    expect((await workGET(new Request("http://x", { headers: h }), { params: { workId: "%E0%A4%A" } })).status).toBe(404);
    expect((await dashboardGET(new Request("http://x/api/dashboard?status=EXCLUDED", { headers: h }))).status).toBe(400);
  });

  it("auth, validation, 404 and payloads", async () => {
    await submit(org.hf, { workId: "A-1", reportDate: D48 });
    const token = (await createToken(org.exec.id, "t")).token;
    const h = { authorization: `Bearer ${token}` };
    expect((await dashboardGET(new Request("http://x/api/dashboard"))).status).toBe(401);
    expect((await worksGET(new Request("http://x/api/works"))).status).toBe(401);
    expect((await workGET(new Request("http://x"), { params: { workId: "A-1" } })).status).toBe(401);
    expect((await dashboardGET(new Request("http://x/api/dashboard?week=bad", { headers: h }))).status).toBe(400);
    const ok = await dashboardGET(new Request("http://x/api/dashboard?week=2026-W48&department=&manager=&status=", { headers: h }));
    expect(ok.status).toBe(200);
    expect((await ok.json()).kpi.total).toBe(1);
    const bad = await dashboardGET(new Request("http://x/api/dashboard?week=2026-W48&status=WAT", { headers: h }));
    expect(bad.status).toBe(400);
    expect((await worksGET(new Request("http://x/api/works", { headers: h }))).status).toBe(200);
    const w = await workGET(new Request("http://x", { headers: h }), { params: { workId: "A-1" } });
    expect(w.status).toBe(200);
    expect((await w.json()).work.workId).toBe("A-1");
    expect((await workGET(new Request("http://x", { headers: h }), { params: { workId: "zzz" } })).status).toBe(404);
  });
});
