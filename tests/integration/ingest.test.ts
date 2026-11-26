import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));

import { readFileSync } from "node:fs";
import { prisma } from "@/lib/prisma";
import { submitReport } from "@/server/ingest";
import type { AuthUser } from "@/lib/session";
import { resetDb } from "./setup";

const example = readFileSync("tests/fixtures/example.md", "utf8");
const NOW = new Date("2026-11-27T03:00:00Z");

let hf: AuthUser, dev: AuthUser, exec: AuthUser, admin: AuthUser;

async function mk(
  username: string,
  role: "MANAGER" | "EXEC" | "ADMIN",
  departmentId: number | null,
): Promise<AuthUser> {
  const u = await prisma.user.create({
    data: { username, passwordHash: "x", displayName: username, role, departmentId },
  });
  return { id: u.id, username, role, departmentId };
}

function withDate(md: string, date: string) {
  return md.replace(/^report_date: .*$/m, `report_date: ${date}`);
}

beforeEach(async () => {
  await resetDb(prisma);
  const d1 = await prisma.department.create({ data: { name: "Health Flow" } });
  const d2 = await prisma.department.create({ data: { name: "BMS Development" } });
  hf = await mk("mgr-hf", "MANAGER", d1.id);
  dev = await mk("mgr-dev", "MANAGER", d2.id);
  exec = await mk("exec", "EXEC", null);
  admin = await mk("admin", "ADMIN", null);
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("submitReport", () => {
  it("accepts example as new work", async () => {
    const r = await submitReport(example, hf, { dryRun: false, now: NOW });
    expect(r.errors).toEqual([]);
    expect(r.accepted).toBe(true);
    expect(r.week).toBe("2026-W48");
    expect(r.version).toBe(1);
    expect(r.progress!.overall).toBe(49.9);
    const w = await prisma.work.findUniqueOrThrow({ where: { workId: "HF-ATLAS-RAM" } });
    expect(w.managerId).toBe(hf.id);
    const rep = await prisma.report.findUniqueOrThrow({ where: { id: r.reportId! } });
    expect(rep.isLatest).toBe(true);
    expect(rep.reportDate.toISOString().slice(0, 10)).toBe("2026-11-26");
  });

  it("stores workstream and blockedIssues", async () => {
    const r = await submitReport(example, hf, { dryRun: false, now: NOW });
    const w = await prisma.work.findUniqueOrThrow({ where: { workId: "HF-ATLAS-RAM" } });
    expect(w.workstream).toBe("Product Development");
    const rep = await prisma.report.findUniqueOrThrow({ where: { id: r.reportId! } });
    expect(rep.blockedIssues).toBe(1);
    await submitReport(example.replace("workstream: Product Development", "workstream: Marketing"), hf, { dryRun: false, now: NOW });
    expect((await prisma.work.findUniqueOrThrow({ where: { workId: "HF-ATLAS-RAM" } })).workstream).toBe("Marketing");
  });

  it("dry run writes nothing", async () => {
    const r = await submitReport(example, hf, { dryRun: true, now: NOW });
    expect(r.accepted).toBe(true);
    expect(r.reportId).toBeNull();
    expect(await prisma.report.count()).toBe(0);
    expect(await prisma.work.count()).toBe(0);
  });

  it("resubmit same week bumps version", async () => {
    await submitReport(example, hf, { dryRun: false, now: NOW });
    const r = await submitReport(example, hf, { dryRun: false, now: NOW });
    expect(r.version).toBe(2);
    expect(await prisma.report.count({ where: { isLatest: true } })).toBe(1);
    expect(await prisma.report.count()).toBe(2);
  });

  it("concurrent submits get distinct versions", async () => {
    const rs = await Promise.all([
      submitReport(example, hf, { dryRun: false, now: NOW }),
      submitReport(example, hf, { dryRun: false, now: NOW }),
    ]);
    expect(rs.every((r) => r.accepted)).toBe(true);
    expect(rs.map((r) => r.version).sort()).toEqual([1, 2]);
    expect(await prisma.report.count({ where: { isLatest: true } })).toBe(1);
  });

  it("PROGRESS_UNCHANGED", async () => {
    await submitReport(withDate(example, "2026-11-19"), hf, {
      dryRun: false,
      now: new Date("2026-11-20T03:00:00Z"),
    });
    const r = await submitReport(example, hf, { dryRun: false, now: NOW });
    expect(r.accepted).toBe(true);
    expect(r.warnings.map((w) => w.code)).toContain("PROGRESS_UNCHANGED");
  });

  it("rejects report older than previous week", async () => {
    const now = new Date("2026-11-29T17:30:00Z"); // Mon 2026-11-30 in Bangkok -> W49
    const old = await submitReport(withDate(example, "2026-11-16"), hf, { dryRun: false, now });
    expect(old.accepted).toBe(false);
    expect(old.errors.map((e) => e.code)).toContain("REPORT_TOO_OLD");
    const prev = await submitReport(withDate(example, "2026-11-23"), hf, { dryRun: false, now });
    expect(prev.accepted).toBe(true);
    expect(prev.warnings.map((w) => w.code)).toContain("REPORT_DATE_PREVIOUS_WEEK");
  });

  it("FORBIDDEN", async () => {
    await submitReport(example, hf, { dryRun: false, now: NOW });
    const a = await submitReport(example, dev, { dryRun: false, now: NOW });
    expect(a.accepted).toBe(false);
    expect(a.errors.map((e) => e.code)).toContain("FORBIDDEN");
    const b = await submitReport(example, exec, { dryRun: false, now: NOW });
    expect(b.errors.map((e) => e.code)).toContain("FORBIDDEN");
    const c = await submitReport(example, admin, { dryRun: false, now: NOW });
    expect(c.accepted).toBe(true);
    expect(c.version).toBe(2);
  });

  it("FORBIDDEN for new work in another department", async () => {
    const r = await submitReport(example, dev, { dryRun: false, now: NOW });
    expect(r.errors.map((e) => e.code)).toContain("FORBIDDEN");
  });

  it("DEPARTMENT_UNKNOWN", async () => {
    const r = await submitReport(example.replace("department: Health Flow", "department: Marketing"), admin, {
      dryRun: false,
      now: NOW,
    });
    expect(r.accepted).toBe(false);
    expect(r.errors.map((e) => e.code)).toContain("DEPARTMENT_UNKNOWN");
  });

  it("rejects a report_date in a future week", async () => {
    const r = await submitReport(withDate(example, "2026-11-30"), hf, { dryRun: false, now: NOW });
    expect(r.accepted).toBe(false);
    expect(r.errors.map((e) => e.code)).toContain("REPORT_DATE_FUTURE_WEEK");
    expect(await prisma.report.count()).toBe(0);
  });

  it("accepts a future day in the current week with a warning", async () => {
    const r = await submitReport(withDate(example, "2026-11-28"), hf, { dryRun: false, now: NOW });
    expect(r.accepted).toBe(true);
    expect(r.warnings.map((w) => w.code)).toContain("REPORT_DATE_FUTURE");
  });

  it("DEPARTMENT_MISMATCH keeps stored department", async () => {
    await submitReport(example, hf, { dryRun: false, now: NOW });
    const r = await submitReport(example.replace("department: Health Flow", "department: BMS Development"), admin, {
      dryRun: false,
      now: NOW,
    });
    expect(r.accepted).toBe(true);
    expect(r.warnings.map((w) => w.code)).toContain("DEPARTMENT_MISMATCH");
    const w = await prisma.work.findUniqueOrThrow({ where: { workId: "HF-ATLAS-RAM" } });
    expect(w.departmentId).toBe(hf.departmentId);
  });

  it("other-department manager cannot touch existing work (title/owner unchanged)", async () => {
    await submitReport(example, hf, { dryRun: false, now: NOW });
    const edited = example.replace(/^title: .*$/m, "title: Hijacked").replace(/^owner: .*$/m, "owner: Evil");
    const r = await submitReport(edited, dev, { dryRun: false, now: NOW });
    expect(r.errors.map((e) => e.code)).toContain("FORBIDDEN");
    const w = await prisma.work.findUniqueOrThrow({ where: { workId: "HF-ATLAS-RAM" } });
    expect(w.title).not.toBe("Hijacked");
    expect(w.ownerName).toBe("Nuntachai");
    expect(await prisma.report.count()).toBe(1);
  });

  it("WORK_INACTIVE: manager rejected, ADMIN may still submit and the work stays inactive", async () => {
    await submitReport(example, hf, { dryRun: false, now: NOW });
    await prisma.work.update({ where: { workId: "HF-ATLAS-RAM" }, data: { active: false } });
    const r = await submitReport(example, hf, { dryRun: false, now: NOW });
    expect(r.accepted).toBe(false);
    expect(r.errors.map((e) => e.code)).toContain("WORK_INACTIVE");
    expect(r.errors[0].message).toContain("ติดต่อ ADMIN");
    expect(await prisma.report.count()).toBe(1);
    const a = await submitReport(example, admin, { dryRun: false, now: NOW });
    expect(a.accepted).toBe(true);
    const w = await prisma.work.findUniqueOrThrow({ where: { workId: "HF-ATLAS-RAM" } });
    expect(w.active).toBe(false);
  });

  it("late previous-week submission does not overwrite newer Work metadata", async () => {
    const cur = example.replace(/^title: .*$/m, "title: Newer Title").replace(/^owner: .*$/m, "owner: Newer Owner");
    expect((await submitReport(cur, hf, { dryRun: false, now: NOW })).accepted).toBe(true);
    const late = withDate(example, "2026-11-20").replace(/^title: .*$/m, "title: Old Title").replace(/^owner: .*$/m, "owner: Old Owner");
    const r = await submitReport(late, hf, { dryRun: false, now: NOW });
    expect(r.accepted).toBe(true);
    const w = await prisma.work.findUniqueOrThrow({ where: { workId: "HF-ATLAS-RAM" } });
    expect(w.title).toBe("Newer Title");
    expect(w.ownerName).toBe("Newer Owner");
    // a same/newer week still updates
    await submitReport(example.replace(/^title: .*$/m, "title: Latest"), hf, { dryRun: false, now: NOW });
    expect((await prisma.work.findUniqueOrThrow({ where: { workId: "HF-ATLAS-RAM" } })).title).toBe("Latest");
  });

  it("WORK_INACTIVE also enforced inside the transaction (deactivated between pre-check and txn)", async () => {
    await submitReport(example, hf, { dryRun: false, now: NOW });
    // The pre-check (outside the txn) has passed by the time $transaction is called: deactivate then.
    const origTx = prisma.$transaction.bind(prisma) as (...a: unknown[]) => Promise<unknown>;
    const spy = vi.spyOn(prisma, "$transaction").mockImplementation((async (...args: unknown[]) => {
      await prisma.work.update({ where: { workId: "HF-ATLAS-RAM" }, data: { active: false } });
      return origTx(...args);
    }) as never);
    try {
      const r = await submitReport(example, hf, { dryRun: false, now: NOW });
      expect(r.accepted).toBe(false);
      expect(r.errors.map((e) => e.code)).toContain("WORK_INACTIVE");
      expect(await prisma.report.count()).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });
});
