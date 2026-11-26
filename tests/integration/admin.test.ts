import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));

import { readFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createToken } from "@/lib/tokens";
import { submitReport } from "@/server/ingest";
import { GET as usersGET, POST as usersPOST, PATCH as usersPATCH } from "@/app/api/admin/users/route";
import { GET as deptsGET, POST as deptsPOST, PATCH as deptsPATCH } from "@/app/api/admin/departments/route";
import { GET as worksGET, PATCH as worksPATCH } from "@/app/api/admin/works/route";
import { POST as passwordPOST } from "@/app/api/profile/password/route";
import { resetDb } from "./setup";
import { seedOrg } from "./helpers";

const example = readFileSync("tests/fixtures/example.md", "utf8");
const NOW = new Date("2026-11-27T03:00:00Z");

let org: Awaited<ReturnType<typeof seedOrg>>;
let adminTok: string;
let mgrTok: string;

beforeEach(async () => {
  await resetDb(prisma);
  org = await seedOrg(prisma);
  adminTok = (await createToken(org.admin.id, "t")).token;
  mgrTok = (await createToken(org.hf.id, "t")).token;
});
afterAll(async () => {
  await prisma.$disconnect();
});

const req = (method: string, tok: string, body?: unknown) =>
  new Request("http://x/api/admin", {
    method,
    headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("admin routes: authorization", () => {
  it("MANAGER gets 403 on every admin route", async () => {
    for (const res of [
      await usersGET(req("GET", mgrTok)),
      await usersPOST(req("POST", mgrTok, {})),
      await usersPATCH(req("PATCH", mgrTok, {})),
      await deptsGET(req("GET", mgrTok)),
      await deptsPOST(req("POST", mgrTok, { name: "x" })),
      await deptsPATCH(req("PATCH", mgrTok, {})),
      await worksGET(req("GET", mgrTok)),
      await worksPATCH(req("PATCH", mgrTok, {})),
    ]) {
      expect(res.status).toBe(403);
    }
  });

  it("unauthenticated gets 401", async () => {
    expect((await usersGET(new Request("http://x"))).status).toBe(401);
  });
});

describe("admin works", () => {
  it("reassigning the manager lets the new manager submit", async () => {
    const first = await submitReport(example, org.hf, { dryRun: false, now: NOW });
    expect(first.accepted).toBe(true);
    const denied = await submitReport(example, org.dev, { dryRun: true, now: NOW });
    expect(denied.accepted).toBe(false);

    const w = await prisma.work.findUniqueOrThrow({ where: { workId: "HF-ATLAS-RAM" } });
    const res = await worksPATCH(req("PATCH", adminTok, { workId: w.workId, managerId: org.dev.id }));
    expect(res.status).toBe(200);
    expect((await prisma.work.findUniqueOrThrow({ where: { id: w.id } })).managerId).toBe(org.dev.id);

    const ok = await submitReport(example, org.dev, { dryRun: true, now: NOW });
    expect(ok.errors).toEqual([]);
    expect(ok.accepted).toBe(true);
  });

  it("moves department; validates targets", async () => {
    await submitReport(example, org.hf, { dryRun: false, now: NOW });
    const w = await prisma.work.findUniqueOrThrow({ where: { workId: "HF-ATLAS-RAM" } });
    expect((await worksPATCH(req("PATCH", adminTok, { workId: w.workId, departmentId: org.devDept.id }))).status).toBe(200);
    expect((await prisma.work.findUniqueOrThrow({ where: { id: w.id } })).departmentId).toBe(org.devDept.id);
    expect((await worksPATCH(req("PATCH", adminTok, { workId: w.workId, departmentId: 99999 }))).status).toBe(400);
    expect((await worksPATCH(req("PATCH", adminTok, { workId: w.workId, managerId: org.exec.id }))).status).toBe(400);
    expect((await worksPATCH(req("PATCH", adminTok, { workId: "NOPE", active: false }))).status).toBe(404);
    const list = await (await worksGET(req("GET", adminTok))).json();
    expect(list.works).toHaveLength(1);
  });
});

describe("admin departments", () => {
  it("deactivating a department makes submitReport return DEPARTMENT_UNKNOWN", async () => {
    const res = await deptsPATCH(req("PATCH", adminTok, { id: org.hfDept.id, active: false }));
    expect(res.status).toBe(200);
    const r = await submitReport(example, org.hf, { dryRun: true, now: NOW });
    expect(r.accepted).toBe(false);
    expect(r.errors.map((e) => e.code)).toContain("DEPARTMENT_UNKNOWN");
  });

  it("creates; duplicate name -> 409", async () => {
    expect((await deptsPOST(req("POST", adminTok, { name: "QA" }))).status).toBe(201);
    expect((await deptsPOST(req("POST", adminTok, { name: "QA" }))).status).toBe(409);
    expect((await deptsPOST(req("POST", adminTok, { name: " " }))).status).toBe(400);
  });
});

describe("admin users", () => {
  const newUser = (o: object = {}) => ({
    username: "newbie",
    displayName: "New",
    role: "MANAGER",
    departmentId: org.hfDept.id,
    password: "longenough1",
    ...o,
  });

  it("creates a user with a bcrypt hash, never returning passwordHash", async () => {
    const res = await usersPOST(req("POST", adminTok, newUser()));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain("passwordHash");
    const row = await prisma.user.findUniqueOrThrow({ where: { username: "newbie" } });
    expect(await bcrypt.compare("longenough1", row.passwordHash)).toBe(true);
    expect(row.passwordHash.split("$")[2]).toBe("12");
    const list = await (await usersGET(req("GET", adminTok))).json();
    expect(JSON.stringify(list)).not.toContain("passwordHash");
  });

  it("password < 8 chars -> 400 (create and patch)", async () => {
    expect((await usersPOST(req("POST", adminTok, newUser({ password: "short" })))).status).toBe(400);
    expect((await usersPATCH(req("PATCH", adminTok, { id: org.hf.id, password: "short" }))).status).toBe(400);
  });

  it("duplicate username -> 409; bad department -> 400", async () => {
    expect((await usersPOST(req("POST", adminTok, newUser({ username: "mgr-hf" })))).status).toBe(409);
    expect((await usersPOST(req("POST", adminTok, newUser({ departmentId: 99999 })))).status).toBe(400);
  });

  it("patches role/department/active/password", async () => {
    const res = await usersPATCH(
      req("PATCH", adminTok, { id: org.hf.id, role: "EXEC", departmentId: null, active: false, password: "anotherlong1" }),
    );
    expect(res.status).toBe(200);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: org.hf.id } });
    expect(row.role).toBe("EXEC");
    expect(row.active).toBe(false);
    expect(row.departmentId).toBeNull();
    expect(await bcrypt.compare("anotherlong1", row.passwordHash)).toBe(true);
    expect((await usersPATCH(req("PATCH", adminTok, { id: 99999, active: true }))).status).toBe(404);
  });

  it("admin cannot deactivate or demote self", async () => {
    expect((await usersPATCH(req("PATCH", adminTok, { id: org.admin.id, active: false }))).status).toBe(400);
    expect((await usersPATCH(req("PATCH", adminTok, { id: org.admin.id, role: "MANAGER" }))).status).toBe(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: org.admin.id } })).active).toBe(true);
  });
});

describe("POST /api/profile/password", () => {
  beforeEach(async () => {
    await prisma.user.update({
      where: { id: org.hf.id },
      data: { passwordHash: await bcrypt.hash("oldpassword1", 4) },
    });
  });
  const post = (body: unknown) => passwordPOST(req("POST", mgrTok, body));

  it("changes with correct current password", async () => {
    const res = await post({ currentPassword: "oldpassword1", newPassword: "brandnewpass1" });
    expect(res.status).toBe(200);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: org.hf.id } });
    expect(await bcrypt.compare("brandnewpass1", row.passwordHash)).toBe(true);
    expect(row.passwordHash.split("$")[2]).toBe("12");
  });
  it("wrong current -> 403; short new -> 400", async () => {
    expect((await post({ currentPassword: "nope-nope", newPassword: "brandnewpass1" })).status).toBe(403);
    expect((await post({ currentPassword: "oldpassword1", newPassword: "short" })).status).toBe(400);
  });
});
