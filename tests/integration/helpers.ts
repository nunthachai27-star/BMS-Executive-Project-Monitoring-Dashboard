import type { PrismaClient } from "@prisma/client";
import type { AuthUser } from "@/lib/session";

export interface ReportSpec {
  workId: string;
  department: string;
  status: string;
  risk: string;
  reportDate: string;
  dueDate: string;
  done: number;
  total: number;
  startDate?: string;
  title?: string;
  decisions?: { id: string; status: "PENDING" | "DECIDED" }[];
  issues?: { id: string; impact: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"; status?: "OPEN" | "BLOCKED" | "RESOLVED" }[];
  nextActions?: { text: string; done?: boolean }[];
  problem?: string;
  workstream?: string;
  /** adds a BLOCKED issue row (LOW impact) */
  blockedIssue?: boolean;
}

/** Build a valid BMS Progress Format v1 file (single phase, weight 100). */
export function buildReport(s: ReportSpec): string {
  const pct = s.total === 0 ? 0 : Math.round((s.done / s.total) * 1000) / 10;
  const tasks = Array.from({ length: s.total }, (_, i) => `- [${i < s.done ? "x" : " "}] Task ${i + 1}`).join("\n");
  const actions = (s.nextActions ?? [{ text: "Next step" }])
    .map((a) => `- [${a.done ? "x" : " "}] ${a.text} — Owner — 2026-12-31`)
    .join("\n");
  const issueSpecs = [
    ...(s.issues ?? []),
    ...(s.blockedIssue ? [{ id: "ISS-BLK", impact: "LOW" as const, status: "BLOCKED" as const }] : []),
  ];
  const issues = issueSpecs.length
    ? `\n## Issues\n\n| ID | Issue | Impact | Owner | Status | Due |\n|---|---|---|---|---|---|\n${issueSpecs
        .map((i) => `| ${i.id} | Issue ${i.id} | ${i.impact} | Dev | ${i.status ?? "OPEN"} | |`)
        .join("\n")}\n`
    : "";
  const decisions = s.decisions?.length
    ? `\n## Decisions\n\n| ID | Topic | Options | Owner | Due | Status |\n|---|---|---|---|---|---|\n${s.decisions
        .map((d) => `| ${d.id} | Topic ${d.id} | A / B | PO | 2026-12-31 | ${d.status} |`)
        .join("\n")}\n`
    : "";
  return `---
format: bms-progress/1
work_id: ${s.workId}
title: ${s.title ?? `Work ${s.workId}`}
department: ${s.department}
${s.workstream ? `workstream: ${s.workstream}\n` : ""}owner: Owner
report_date: ${s.reportDate}
start_date: ${s.startDate ?? "2026-01-01"}
due_date: ${s.dueDate}
status: ${s.status}
risk: ${s.risk}
---

# ${s.workId}

## Phases

| Phase | Weight | Progress |
|---|---:|---:|
| Build | 100 | ${pct} |

## Tasks

### Build
${tasks}

## Summary

### Problem
${s.problem ?? "No problem"}

### Solution
Do the work

### Result
In progress

### Next Action
${actions}
${issues}${decisions}`;
}

export async function mkUser(
  prisma: PrismaClient,
  username: string,
  role: "MANAGER" | "EXEC" | "ADMIN",
  departmentId: number | null,
): Promise<AuthUser> {
  const u = await prisma.user.create({
    data: { username, passwordHash: "x", displayName: username, role, departmentId },
  });
  return { id: u.id, username, role, departmentId };
}

/** Two departments, an ADMIN, an EXEC and one MANAGER per department. */
export async function seedOrg(prisma: PrismaClient) {
  const hfDept = await prisma.department.create({ data: { name: "Health Flow" } });
  const devDept = await prisma.department.create({ data: { name: "BMS Development" } });
  return {
    hfDept,
    devDept,
    admin: await mkUser(prisma, "admin", "ADMIN", null),
    exec: await mkUser(prisma, "exec", "EXEC", null),
    hf: await mkUser(prisma, "mgr-hf", "MANAGER", hfDept.id),
    dev: await mkUser(prisma, "mgr-dev", "MANAGER", devDept.id),
  };
}
