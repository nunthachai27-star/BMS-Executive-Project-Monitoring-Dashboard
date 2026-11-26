import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));

vi.mock("@/server/ingest", async (orig) => {
  const actual = await orig<typeof import("@/server/ingest")>();
  return {
    ...actual,
    submitReport: (async (...args: Parameters<typeof actual.submitReport>) => {
      if (args[2].fileName === "boom.md") throw new Error("boom");
      return actual.submitReport(...args);
    }) as typeof actual.submitReport,
  };
});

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

  it("multipart: unexpected error on one file does not hide others", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fd = new FormData();
    fd.append("files", new File([fresh()], "good.md", { type: "text/markdown" }));
    fd.append("files", new File(["x"], "boom.md", { type: "text/markdown" }));
    const res = await POST(new Request("http://x/api/reports", { method: "POST", headers: auth(), body: fd }));
    spy.mockRestore();
    expect(res.status).toBe(200);
    const { results } = await res.json();
    expect(results[0].accepted).toBe(true);
    expect(results[1].accepted).toBe(false);
    expect(results[1].file).toBe("boom.md");
    expect(results[1].errors[0].code).toBe("INTERNAL");
  });

  it("content-length over cap -> 413", async () => {
    const res = await POST(
      new Request("http://x/api/reports", {
        method: "POST",
        headers: { ...auth(), "content-type": "text/markdown", "content-length": "5000000" },
        body: "a",
      }),
    );
    expect(res.status).toBe(413);
  });

  it("streamed body over 1 MB without content-length -> 413", async () => {
    const chunk = new Uint8Array(256 * 1024).fill(97);
    let n = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        if (n++ < 6) c.enqueue(chunk);
        else c.close();
      },
    });
    const res = await POST(
      new Request("http://x/api/reports", {
        method: "POST",
        headers: { ...auth(), "content-type": "text/markdown" },
        body,
        duplex: "half",
      } as RequestInit),
    );
    expect(res.status).toBe(413);
  });

  it("multipart with more than 20 files -> 413", async () => {
    const fd = new FormData();
    for (let i = 0; i < 21; i++) fd.append("files", new File(["x"], `f${i}.md`));
    const res = await POST(new Request("http://x/api/reports", { method: "POST", headers: auth(), body: fd }));
    expect(res.status).toBe(413);
  });

  it("multipart with a mixed-case boundary is accepted", async () => {
    const b = "----WebKitFormBoundaryAbCdEf123";
    const CRLF = String.fromCharCode(13, 10);
    const body = [
      `--${b}`,
      'Content-Disposition: form-data; name="files"; filename="good.md"',
      "Content-Type: text/markdown",
      "",
      fresh(),
      `--${b}--`,
      "",
    ].join(CRLF);
    const res = await POST(
      new Request("http://x/api/reports", {
        method: "POST",
        headers: { ...auth(), "content-type": `multipart/form-data; boundary=${b}` },
        body,
      }),
    );
    expect(res.status).toBe(200);
    const { results } = await res.json();
    expect(results[0].accepted).toBe(true);
  });
});
