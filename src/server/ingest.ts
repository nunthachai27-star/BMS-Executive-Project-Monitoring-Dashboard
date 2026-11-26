import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/session";
import {
  parseProgressReport,
  type Diagnostic,
  type ParsedReport,
} from "@/lib/progress-format";
import { maxOpenImpact } from "@/lib/rules";
import { canSubmit } from "@/server/permissions";
import { currentWeekKey, previousWeekKey, todayBangkok, weekKeyOf } from "@/lib/week";

export interface SubmitResult {
  accepted: boolean;
  file?: string;
  work_id: string | null;
  week: string | null;
  version: number | null;
  reportId: number | null;
  progress: {
    overall: number;
    declared: number | null;
    phases: { name: string; computed: number; declared: number | null; selfAssessed: boolean }[];
  } | null;
  errors: Diagnostic[];
  warnings: Diagnostic[];
}

const MAX_ATTEMPTS = 3;

const round1 = (n: number) => Math.round(n * 10) / 10;
const toDate = (d: string) => new Date(`${d}T00:00:00Z`);

function rejected(
  base: Partial<SubmitResult>,
  errors: Diagnostic[],
  warnings: Diagnostic[],
  fileName?: string,
): SubmitResult {
  return {
    accepted: false,
    work_id: null,
    week: null,
    version: null,
    reportId: null,
    progress: null,
    ...base,
    ...(fileName !== undefined ? { file: fileName } : {}),
    errors,
    warnings,
  };
}

function isRetryable(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002" || e.code === "P2034") return true;
    const meta = JSON.stringify(e.meta ?? {});
    return meta.includes("40001") || /could not serialize|deadlock/i.test(e.message);
  }
  return false;
}

async function writeReport(
  markdown: string,
  report: ParsedReport,
  user: AuthUser,
  departmentId: number,
  week: string,
  warnings: Diagnostic[],
): Promise<{ id: number; version: number } | "FORBIDDEN" | "WORK_INACTIVE"> {
  const { meta } = report;
  const openIssues = report.issues.filter((i) => i.status !== "RESOLVED");
  const maxImpact = maxOpenImpact(report.issues);
  const t = report.testing;

  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          // Re-check permission against what is actually stored now (the pre-check ran outside this txn).
          const current = await tx.work.findUnique({ where: { workId: meta.workId } });
          if (!canSubmit(user, current, departmentId)) return "FORBIDDEN" as const;
          // ...and the work may have been deactivated since the pre-check.
          if (current && !current.active && user.role !== "ADMIN") return "WORK_INACTIVE" as const;
          // A late report for an earlier week must not overwrite newer Work metadata.
          const newest = current
            ? await tx.report.aggregate({ where: { workRef: current.id }, _max: { weekKey: true } })
            : null;
          const isNewest = !newest?._max.weekKey || week >= newest._max.weekKey;
          const work = current
            ? isNewest
              ? await tx.work.update({
                  where: { id: current.id },
                  data: { title: meta.title, project: meta.project, workstream: meta.workstream, ownerName: meta.owner },
                })
              : current
            : await tx.work.create({
                data: {
                  workId: meta.workId,
                  title: meta.title,
                  departmentId,
                  managerId: user.id,
                  project: meta.project,
                  workstream: meta.workstream,
                  ownerName: meta.owner,
                },
              });
          const agg = await tx.report.aggregate({
            where: { workRef: work.id, weekKey: week },
            _max: { version: true },
          });
          const version = (agg._max.version ?? 0) + 1;
          await tx.report.updateMany({
            where: { workRef: work.id, weekKey: week, isLatest: true },
            data: { isLatest: false },
          });
          const row = await tx.report.create({
            data: {
              workRef: work.id,
              weekKey: week,
              reportDate: toDate(meta.reportDate),
              version,
              isLatest: true,
              submittedById: user.id,
              rawMarkdown: markdown,
              formatVersion: meta.format,
              status: meta.status,
              risk: meta.risk,
              startDate: toDate(meta.startDate),
              dueDate: toDate(meta.dueDate),
              progressComputed: report.progress.overall,
              progressDeclared: report.progress.declaredOverall,
              decisionPending: report.decisions.filter((d) => d.status === "PENDING").length,
              openIssues: openIssues.length,
              blockedIssues: report.issues.filter((i) => i.status === "BLOCKED").length,
              maxOpenIssueImpact: maxImpact,
              testTotal: t?.total ?? null,
              testPassed: t?.passed ?? null,
              testFailed: t?.failed ?? null,
              testPending: t?.pending ?? null,
              parsed: report as unknown as Prisma.InputJsonValue,
              warnings: warnings as unknown as Prisma.InputJsonValue,
            },
          });
          return { id: row.id, version };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (e) {
      if (attempt < MAX_ATTEMPTS && isRetryable(e)) continue;
      throw e;
    }
  }
}

export async function submitReport(
  markdown: string,
  user: AuthUser,
  opts: { dryRun: boolean; now: Date; fileName?: string },
): Promise<SubmitResult> {
  const parsed = parseProgressReport(markdown);
  if (!parsed.report) return rejected({}, parsed.errors, parsed.warnings, opts.fileName);
  const report = parsed.report;
  const { meta } = report;
  const warnings: Diagnostic[] = [...parsed.warnings];
  const base = { work_id: meta.workId };
  const fail = (errors: Diagnostic[], week: string | null = null) =>
    rejected({ ...base, week }, errors, warnings, opts.fileName);

  const dept = await prisma.department.findFirst({
    where: { name: { equals: meta.department.trim(), mode: "insensitive" }, active: true },
  });
  if (!dept) {
    const names = (await prisma.department.findMany({ where: { active: true }, orderBy: { name: "asc" } }))
      .map((d) => d.name)
      .join(", ");
    return fail([
      {
        line: null,
        code: "DEPARTMENT_UNKNOWN",
        message: `ไม่พบหน่วยงาน "${meta.department}" ในระบบ — แก้ค่า department ใน front matter ให้ตรงกับชื่อหน่วยงานที่มีอยู่ (${names || "ยังไม่มีหน่วยงาน"}) หรือให้ผู้ดูแลระบบเพิ่มหน่วยงานก่อน`,
      },
    ]);
  }

  const week = weekKeyOf(meta.reportDate);
  const oldestAllowed = previousWeekKey(currentWeekKey(opts.now));
  if (week < oldestAllowed) {
    return fail(
      [
        {
          line: null,
          code: "REPORT_TOO_OLD",
          message: `report_date ${meta.reportDate} (${week}) เก่าเกินไป — ระบบรับเฉพาะรายงานของสัปดาห์ปัจจุบันและสัปดาห์ก่อนหน้า (ตั้งแต่ ${oldestAllowed}) ให้แก้ report_date เป็นวันที่ส่งรายงานจริง`,
        },
      ],
      week,
    );
  }
  if (week > currentWeekKey(opts.now)) {
    return fail(
      [
        {
          line: null,
          code: "REPORT_DATE_FUTURE_WEEK",
          message: `report_date ${meta.reportDate} (${week}) อยู่ในสัปดาห์ถัดไป — report_date ต้องอยู่ในสัปดาห์ปัจจุบันหรือสัปดาห์ก่อนหน้า (${oldestAllowed} ถึง ${currentWeekKey(opts.now)}) ให้แก้เป็นวันที่ส่งรายงานจริง`,
        },
      ],
      week,
    );
  }
  if (meta.reportDate > todayBangkok(opts.now)) {
    warnings.push({
      line: null,
      code: "REPORT_DATE_FUTURE",
      message: `report_date ${meta.reportDate} เป็นวันในอนาคต — ตรวจสอบว่าระบุวันที่ถูกต้อง (ควรเป็นวันที่ทำรายงาน)`,
    });
  }
  if (week === oldestAllowed && week !== currentWeekKey(opts.now)) {
    warnings.push({
      line: null,
      code: "REPORT_DATE_PREVIOUS_WEEK",
      message: `รายงานนี้เป็นของสัปดาห์ก่อนหน้า (${week}) — ระบบบันทึกให้ แต่ควรส่งภายในสัปดาห์ของรายงาน`,
    });
  }

  // Permission (spec 5.2.0)
  const existing = await prisma.work.findUnique({ where: { workId: meta.workId } });
  const inactive = (): SubmitResult =>
    fail([{ line: null, code: "WORK_INACTIVE", message: `งาน ${meta.workId} ถูกปิดใช้งาน ติดต่อ ADMIN` }], week);
  const forbidden = (isExisting: boolean): SubmitResult => {
    const message = isExisting
      ? `คุณไม่มีสิทธิ์ส่งรายงานของงาน ${meta.workId} — ผู้ที่ส่งได้คือผู้จัดการที่สร้างงานนี้ ผู้จัดการ (MANAGER) ของหน่วยงานเดียวกับงาน หรือผู้ดูแลระบบ (ADMIN) โปรดติดต่อผู้เหล่านี้`
      : `คุณไม่มีสิทธิ์สร้างงานใหม่ในหน่วยงาน "${dept.name}" — งานใหม่สร้างได้โดยผู้จัดการ (MANAGER) ของหน่วยงานนั้นหรือผู้ดูแลระบบ (ADMIN) เท่านั้น (ผู้บริหาร EXEC ส่งรายงานไม่ได้) ตรวจสอบค่า department ใน front matter`;
    return fail([{ line: null, code: "FORBIDDEN", message }], week);
  };
  if (!canSubmit(user, existing, dept.id)) return forbidden(existing !== null);
  if (existing && !existing.active && user.role !== "ADMIN") {
    return inactive();
  }

  if (existing && existing.departmentId !== dept.id) {
    warnings.push({
      line: null,
      code: "DEPARTMENT_MISMATCH",
      message: `department "${meta.department}" ต่างจากหน่วยงานที่บันทึกไว้ของงาน ${meta.workId} — ระบบใช้หน่วยงานเดิมต่อไป เฉพาะผู้ดูแลระบบ (ADMIN) ย้ายหน่วยงานได้ ให้ ADMIN ย้ายฝ่ายในหน้า Admin หรือแก้ department ในไฟล์ให้ตรงกับของเดิม`,
    });
  }

  // Compare with the latest report from any earlier week
  if (existing) {
    const prev = await prisma.report.findFirst({
      where: { workRef: existing.id, isLatest: true, weekKey: { lt: week } },
      orderBy: { weekKey: "desc" },
    });
    if (prev && round1(prev.progressComputed) === round1(report.progress.overall)) {
      warnings.push({
        line: null,
        code: "PROGRESS_UNCHANGED",
        message: `ความคืบหน้ารวม ${round1(report.progress.overall)}% เท่ากับรายงาน ${prev.weekKey} — ถ้ามีงานคืบหน้า ให้ติ๊ก [x] งานที่เสร็จแล้วในหัวข้อ Progress ก่อนส่ง`,
      });
    }
  }

  const progress = {
    overall: round1(report.progress.overall),
    declared: report.progress.declaredOverall === null ? null : round1(report.progress.declaredOverall),
    phases: report.progress.phases.map((p) => ({
      name: p.name,
      computed: round1(p.computed),
      declared: p.declared,
      selfAssessed: p.selfAssessed,
    })),
  };

  const result = (version: number | null, reportId: number | null): SubmitResult => ({
    accepted: true,
    ...(opts.fileName !== undefined ? { file: opts.fileName } : {}),
    work_id: meta.workId,
    week,
    version,
    reportId,
    progress,
    errors: [],
    warnings,
  });

  if (opts.dryRun) {
    const agg = existing
      ? await prisma.report.aggregate({ where: { workRef: existing.id, weekKey: week }, _max: { version: true } })
      : null;
    return result((agg?._max.version ?? 0) + 1, null);
  }

  const saved = await writeReport(markdown, report, user, dept.id, week, warnings);
  if (saved === "FORBIDDEN") return forbidden(true);
  if (saved === "WORK_INACTIVE") return inactive();
  return result(saved.version, saved.id);
}
