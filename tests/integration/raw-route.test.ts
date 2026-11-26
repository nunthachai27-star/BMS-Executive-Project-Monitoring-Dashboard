import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));

import { prisma } from "@/lib/prisma";
import { submitReport } from "@/server/ingest";
import { createToken } from "@/lib/tokens";
import { getReportVersion } from "@/server/weekView";
import { GET } from "@/app/(app)/works/[workId]/raw/route";
import { resetDb } from "./setup";
import { buildReport, seedOrg } from "./helpers";

let token: string;
const ids: Record<string, number> = {};

async function submit(workId: string, reportDate: string, done: number) {
  const md = buildReport({ workId, department: "Health Flow", status: "IN_PROGRESS", risk: "LOW", reportDate, dueDate: "2026-12-31", done, total: 4 });
  const org = await prisma.user.findFirstOrThrow({ where: { username: "mgr-hf" } });
  const r = await submitReport(md, { id: org.id, username: org.username, role: "MANAGER", departmentId: org.departmentId }, { dryRun: false, now: new Date(`${reportDate}T05:00:00Z`) });
  expect(r.accepted).toBe(true);
  return (r as { reportId: number }).reportId;
}

beforeEach(async () => {
  await resetDb(prisma);
  const org = await seedOrg(prisma);
  token = (await createToken(org.hf.id, "t")).token;
  ids.old = await submit("A-1", "2026-11-19", 1);
  ids.new = await submit("A-1", "2026-11-26", 2);
  ids.other = await submit("B-1", "2026-11-26", 1);
});
afterAll(async () => {
  await prisma.$disconnect();
});

const call = (workId: string, qs = "", headers: Record<string, string> | null = null) =>
  GET(new Request(`http://x/works/${workId}/raw${qs}`, { headers: headers ?? { authorization: `Bearer ${token}` } }), { params: { workId } });

describe("GET /works/[workId]/raw", () => {
  it("returns the latest raw markdown as text/plain with safe headers", async () => {
    const res = await call("A-1");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-disposition")).toBe('inline; filename="A-1-2026-W48-v1.md"');
    const text = await res.text();
    expect(text).toContain("work_id: A-1");
    expect(text).toContain("Task 2");
  });

  it("?report=<id> returns that older version", async () => {
    const res = await call("A-1", `?report=${ids.old}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain("A-1-2026-W47-v1.md");
  });

  it("report of another work, bad id, unknown work -> 404", async () => {
    expect((await call("A-1", `?report=${ids.other}`)).status).toBe(404);
    expect((await call("A-1", "?report=abc")).status).toBe(404);
    expect((await call("A-1", "?report=99999")).status).toBe(404);
    expect((await call("NOPE-1")).status).toBe(404);
  });

  it("no auth -> 401", async () => {
    expect((await call("A-1", "", {})).status).toBe(401);
  });

  it("getReportVersion enforces ownership", async () => {
    expect((await getReportVersion("A-1", ids.old))?.version).toBe(1);
    expect(await getReportVersion("A-1", ids.other)).toBeNull();
    expect((await getReportVersion("A-1"))?.reportId).toBe(ids.new);
  });
});
