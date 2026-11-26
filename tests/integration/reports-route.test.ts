import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));

import { readFileSync } from "node:fs";
import { prisma } from "@/lib/prisma";
import { createToken } from "@/lib/tokens";
import { POST } from "@/app/api/reports/route";
import { GET } from "@/app/api/reports/[id]/route";
import { resetDb } from "./setup";

const example = readFileSync("tests/fixtures/example.md", "utf8");
let token: string;

beforeEach(async () => {
  await resetDb(prisma);
  const d = await prisma.department.create({ data: { name: "Health Flow" } });
  const u = await prisma.user.create({
    data: { username: "mgr", passwordHash: "x", displayName: "m", role: "MANAGER", departmentId: d.id },
  });
  token = (await createToken(u.id, "t")).token;
});
afterAll(async () => {
  await prisma.$disconnect();
});

const auth = () => ({ authorization: `Bearer ${token}` });
// Route uses the real clock, so date the report today (Bangkok) to stay inside the window.
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
const fresh = () =>
  example.replace(/^report_date: .*$/m, `report_date: ${today()}`).replace(/^start_date: .*$/m, "start_date: 2026-01-01");

const md = (body: string, url = "http://x/api/reports") =>
  new Request(url, { method: "POST", headers: { ...auth(), "content-type": "text/markdown" }, body });

describe("POST /api/reports", () => {
  it("text/markdown bad file -> 422", async () => {
    const res = await POST(md("nope"));
    expect(res.status).toBe(422);
    expect((await res.json()).accepted).toBe(false);
  });

  it("text/markdown good file -> 200 and GET by id", async () => {
    const res = await POST(md(fresh()));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.accepted).toBe(true);
    const g = await GET(new Request("http://x", { headers: auth() }), { params: { id: String(body.reportId) } });
    expect(g.status).toBe(200);
    expect((await g.json()).report.parsed.meta.workId).toBe("HF-ATLAS-RAM");
    const bad = await GET(new Request("http://x", { headers: auth() }), { params: { id: "abc" } });
    expect(bad.status).toBe(404);
    const noauth = await GET(new Request("http://x"), { params: { id: "1" } });
    expect(noauth.status).toBe(401);
  });

  it("dry_run writes nothing", async () => {
    const res = await POST(md(fresh(), "http://x/api/reports?dry_run=1"));
    expect(res.status).toBe(200);
    expect(await prisma.report.count()).toBe(0);
  });

  it("multipart: one good + one bad -> 200", async () => {
    const fd = new FormData();
    fd.append("files", new File([fresh()], "good.md", { type: "text/markdown" }));
    fd.append("files", new File(["nope"], "bad.md", { type: "text/markdown" }));
    const res = await POST(new Request("http://x/api/reports", { method: "POST", headers: auth(), body: fd }));
    expect(res.status).toBe(200);
    const { results } = await res.json();
    expect(results[0].accepted).toBe(true);
    expect(results[0].file).toBe("good.md");
    expect(results[1].accepted).toBe(false);
    expect(results[1].file).toBe("bad.md");
  });

  it("no auth -> 401", async () => {
    const res = await POST(
      new Request("http://x/api/reports", { method: "POST", headers: { "content-type": "text/markdown" }, body: example }),
    );
    expect(res.status).toBe(401);
  });

  it("1.5 MB body -> 413", async () => {
    const res = await POST(md("a".repeat(1_500_000)));
    expect(res.status).toBe(413);
  });

  it("unsupported content type -> 415", async () => {
    const res = await POST(
      new Request("http://x/api/reports", {
        method: "POST",
        headers: { ...auth(), "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(res.status).toBe(415);
  });
});
