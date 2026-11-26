import { prisma } from "@/lib/prisma";
import type { Diagnostic, ParsedReport, Severity, WorkStatus } from "@/lib/progress-format";
import {
  decisionRequired,
  departmentStatus,
  displayRisk,
  displayStatus,
  kpiBucket,
  workHealth,
  type Health,
  type DeptStatus,
  type DisplayStatus,
  type KpiBucket,
} from "@/lib/rules";
import { currentWeekKey, formatWeekThai, todayBangkok, weekRange } from "@/lib/week";

export interface WeekFilters {
  department?: number;
  manager?: number;
  status?: KpiBucket;
  workstream?: string;
}

export const OTHER_WORKSTREAM = "อื่น ๆ";

export interface WorkRow {
  workId: string;
  title: string;
  department: { id: number; name: string };
  manager: { id: number; name: string };
  ownerName: string;
  reportId: number;
  reportWeek: string;
  submittedThisWeek: boolean;
  status: DisplayStatus;
  bucket: KpiBucket;
  risk: Severity;
  decisionRequired: boolean;
  progress: number;
  dueDate: string;
  impact: string | null;
  nextAction: string | null;
  problem: string;
  workstream: string;
  health: Health;
  blockedIssues: number;
}

type Bucket = Exclude<KpiBucket, "EXCLUDED">;

export interface WeekView {
  week: string;
  label: string;
  range: { start: string; end: string };
  lastUpdated: string | null;
  kpi: {
    total: number;
    inProgress: number;
    done: number;
    notStarted: number;
    late: number;
    highRisk: number;
    decisionRequired: number;
    managersNotSubmitted: number;
    worksNotSubmitted: number;
  };
  donut: Record<Bucket, number>;
  byDepartment: {
    id: number;
    name: string;
    total: number;
    inProgress: number;
    notStarted: number;
    highRisk: number;
    late: number;
    done: number;
    status: DeptStatus;
  }[];
  riskCounts: Record<Severity, number>;
  attention: WorkRow[];
  managers: {
    id: number;
    name: string;
    department: string;
    total: number;
    risky: number;
    notStarted: number;
    reportedAll: boolean;
  }[];
  works: WorkRow[];
  health: { total: number; done: number; onTrack: number; atRisk: number; blocked: number; notStarted: number };
  byWorkstream: {
    name: string;
    total: number;
    avgProgress: number;
    done: number;
    normal: number;
    risk: number;
    late: number;
  }[];
  decisions: {
    workId: string;
    title: string;
    id: string;
    topic: string;
    options: string;
    owner: string;
    due: string | null;
    overdue: boolean;
  }[];
}

const RISK_ORDER: Record<Severity, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
const round1 = (n: number) => Math.round(n * 10) / 10;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

const reportSelect = {
  id: true,
  weekKey: true,
  version: true,
  isLatest: true,
  status: true,
  risk: true,
  dueDate: true,
  progressComputed: true,
  decisionPending: true,
  blockedIssues: true,
  maxOpenIssueImpact: true,
  parsed: true,
  warnings: true,
  submittedAt: true,
  submittedBy: { select: { displayName: true } },
} as const;

const workInclude = {
  department: true,
  manager: { select: { id: true, displayName: true, department: { select: { name: true } } } },
} as const;

type WorkWith = {
  workId: string;
  title: string;
  ownerName: string;
  workstream: string | null;
  department: { id: number; name: string };
  manager: { id: number; displayName: string };
};
type ReportWith = {
  id: number;
  weekKey: string;
  status: string;
  risk: string;
  dueDate: Date;
  progressComputed: number;
  decisionPending: number;
  blockedIssues: number;
  maxOpenIssueImpact: string | null;
  parsed: unknown;
};

function toRow(work: WorkWith, r: ReportWith, week: string, today: string): WorkRow {
  const parsed = r.parsed as ParsedReport;
  const status = r.status as WorkStatus;
  const due = ymd(r.dueDate);
  const shown = displayStatus(status, due, today);
  const bucket = kpiBucket(shown);
  const risk = displayRisk(r.risk as Severity, r.maxOpenIssueImpact as Severity | null);
  return {
    workId: work.workId,
    title: work.title,
    department: { id: work.department.id, name: work.department.name },
    manager: { id: work.manager.id, name: work.manager.displayName },
    ownerName: work.ownerName,
    reportId: r.id,
    reportWeek: r.weekKey,
    submittedThisWeek: r.weekKey === week,
    status: shown,
    bucket,
    risk,
    decisionRequired: decisionRequired(status, r.decisionPending),
    progress: round1(r.progressComputed),
    dueDate: due,
    impact: parsed?.meta?.impact ?? null,
    nextAction: parsed?.summary?.nextActions?.find((a) => !a.done)?.text ?? null,
    problem: parsed?.summary?.problem ?? "",
    workstream: work.workstream ?? OTHER_WORKSTREAM,
    health: workHealth({ bucket, status: shown, risk, blockedIssues: r.blockedIssues }),
    blockedIssues: r.blockedIssues,
  };
}

const isHigh = (r: Severity) => r === "HIGH" || r === "CRITICAL";

export async function getWeekView(week: string, filters: WeekFilters, now: Date): Promise<WeekView> {
  const range = weekRange(week);
  const today = todayBangkok(now) < range.end ? todayBangkok(now) : range.end;

  const works = await prisma.work.findMany({
    where: {
      active: true,
      ...(filters.department !== undefined ? { departmentId: filters.department } : {}),
      ...(filters.manager !== undefined ? { managerId: filters.manager } : {}),
      ...(filters.workstream !== undefined
        ? { workstream: filters.workstream === OTHER_WORKSTREAM ? null : filters.workstream }
        : {}),
    },
    include: {
      ...workInclude,
      reports: { where: { isLatest: true, weekKey: { lte: week } }, orderBy: { weekKey: "desc" }, take: 1, select: reportSelect },
    },
    orderBy: { workId: "asc" },
  });

  const picked: { row: WorkRow; parsed: ParsedReport | undefined; submittedAt: Date; managerDept: string | null }[] = [];
  for (const w of works) {
    const r = w.reports[0];
    if (!r) continue;
    if ((r.status === "DONE" || r.status === "CANCELLED") && r.weekKey < week) continue;
    picked.push({ row: toRow(w, r, week, today), parsed: r.parsed as unknown as ParsedReport | undefined, submittedAt: r.submittedAt, managerDept: w.manager.department?.name ?? null });
  }

  const shown = filters.status ? picked.filter((p) => p.row.bucket === filters.status) : picked;
  const rows = shown.map((p) => p.row);
  const counted = rows.filter((r) => r.bucket !== "EXCLUDED");

  const donut: Record<Bucket, number> = { NOT_STARTED: 0, IN_PROGRESS: 0, WAITING_DECISION: 0, DONE: 0, LATE: 0 };
  const riskCounts: Record<Severity, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  for (const r of counted) {
    donut[r.bucket as Bucket]++;
    riskCounts[r.risk]++;
  }

  const notSubmitted = counted.filter((r) => !r.submittedThisWeek);
  const kpi = {
    total: counted.length,
    inProgress: donut.IN_PROGRESS,
    done: donut.DONE,
    notStarted: donut.NOT_STARTED,
    late: donut.LATE,
    highRisk: counted.filter((r) => isHigh(r.risk)).length,
    decisionRequired: counted.filter((r) => r.decisionRequired).length,
    managersNotSubmitted: new Set(notSubmitted.map((r) => r.manager.id)).size,
    worksNotSubmitted: notSubmitted.length,
  };

  const health = { total: counted.length, done: 0, onTrack: 0, atRisk: 0, blocked: 0, notStarted: 0 };
  const wsMap = new Map<string, { rows: WorkRow[] }>();
  for (const r of counted) {
    if (r.health === "DONE") health.done++;
    else if (r.health === "ON_TRACK") health.onTrack++;
    else if (r.health === "AT_RISK") health.atRisk++;
    else if (r.health === "BLOCKED") health.blocked++;
    else if (r.health === "NOT_STARTED") health.notStarted++;
    const g = wsMap.get(r.workstream);
    if (g) g.rows.push(r);
    else wsMap.set(r.workstream, { rows: [r] });
  }
  const byWorkstream = [...wsMap.entries()]
    .map(([name, { rows: ws }]) => ({
      name,
      total: ws.length,
      avgProgress: round1(ws.reduce((a, r) => a + r.progress, 0) / ws.length),
      done: ws.filter((r) => r.bucket === "DONE").length,
      normal: ws.filter((r) => r.bucket !== "DONE" && r.bucket !== "LATE" && (r.health === "ON_TRACK" || r.health === "NOT_STARTED")).length,
      risk: ws.filter((r) => r.bucket !== "DONE" && r.bucket !== "LATE" && (r.health === "AT_RISK" || r.health === "BLOCKED")).length,
      late: ws.filter((r) => r.bucket === "LATE").length,
    }))
    .sort((a, b) => (a.name === OTHER_WORKSTREAM ? 1 : 0) - (b.name === OTHER_WORKSTREAM ? 1 : 0) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const decisions: WeekView["decisions"] = [];
  for (const p of shown) {
    const r = p.row;
    if (r.bucket === "EXCLUDED") continue;
    for (const d of p.parsed?.decisions ?? []) {
      if (d.status !== "PENDING") continue;
      decisions.push({
        workId: r.workId,
        title: r.title,
        id: d.id,
        topic: d.topic,
        options: d.options,
        owner: d.owner,
        due: d.due,
        overdue: d.due !== null && d.due < today,
      });
    }
  }
  decisions.sort(
    (a, b) =>
      Number(b.overdue) - Number(a.overdue) ||
      (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
      a.workId.localeCompare(b.workId) ||
      a.id.localeCompare(b.id),
  );

  const deptWhere = await prisma.department.findMany({
    where: {
      AND: [
        { OR: [{ active: true }, { id: { in: [...new Set(counted.map((r) => r.department.id))] } }] },
        filters.department !== undefined ? { id: filters.department } : {},
      ],
    },
    orderBy: { name: "asc" },
  });
  const byDepartment = deptWhere.map((d) => {
    const ws = counted.filter((r) => r.department.id === d.id);
    return {
      id: d.id,
      name: d.name,
      total: ws.length,
      inProgress: ws.filter((r) => r.bucket === "IN_PROGRESS").length,
      notStarted: ws.filter((r) => r.bucket === "NOT_STARTED").length,
      highRisk: ws.filter((r) => isHigh(r.risk)).length,
      late: ws.filter((r) => r.bucket === "LATE").length,
      done: ws.filter((r) => r.bucket === "DONE").length,
      status: departmentStatus(ws),
    };
  });

  const attention = counted
    .filter((r) => r.bucket !== "DONE")
    .filter((r) => r.bucket === "NOT_STARTED" || isHigh(r.risk) || r.status === "LATE" || r.decisionRequired)
    .sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk] || a.dueDate.localeCompare(b.dueDate));

  const mgrMap = new Map<number, WeekView["managers"][number]>();
  for (const p of shown) {
    const r = p.row;
    if (r.bucket === "EXCLUDED") continue;
    let m = mgrMap.get(r.manager.id);
    if (!m) {
      m = {
        id: r.manager.id,
        name: r.manager.name,
        department: p.managerDept ?? r.department.name,
        total: 0,
        risky: 0,
        notStarted: 0,
        reportedAll: true,
      };
      mgrMap.set(r.manager.id, m);
    }
    m.total++;
    if (isHigh(r.risk)) m.risky++;
    if (r.bucket === "NOT_STARTED") m.notStarted++;
    if (!r.submittedThisWeek) m.reportedAll = false;
  }
  const managers = [...mgrMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  const last = shown.reduce<Date | null>((acc, p) => (acc === null || p.submittedAt > acc ? p.submittedAt : acc), null);

  return {
    week,
    label: formatWeekThai(week),
    range,
    lastUpdated: last ? last.toISOString() : null,
    kpi,
    donut,
    byDepartment,
    riskCounts,
    attention,
    managers,
    works: rows,
    health,
    byWorkstream,
    decisions,
  };
}

export async function getWorkDetail(workId: string, now: Date = new Date()): Promise<{
  work: WorkRow;
  history: { week: string; version: number; progress: number; submittedAt: string; submittedBy: string; reportId: number }[];
  latest: ParsedReport;
  warnings: Diagnostic[];
} | null> {
  const w = await prisma.work.findUnique({
    where: { workId },
    include: {
      ...workInclude,
      reports: { orderBy: [{ weekKey: "desc" }, { version: "desc" }], select: reportSelect },
    },
  });
  if (!w || w.reports.length === 0) return null;
  const latestReport = w.reports.find((r) => r.isLatest) ?? w.reports[0];
  const week = currentWeekKey(now);
  const today = todayBangkok(now);
  return {
    work: toRow(w, latestReport, week, today),
    history: w.reports.map((r) => ({
      week: r.weekKey,
      version: r.version,
      progress: round1(r.progressComputed),
      submittedAt: r.submittedAt.toISOString(),
      submittedBy: r.submittedBy.displayName,
      reportId: r.id,
    })),
    latest: latestReport.parsed as unknown as ParsedReport,
    warnings: (latestReport.warnings ?? []) as unknown as Diagnostic[],
  };
}

export async function getSubmissionGrid(
  weeks: string[],
  now: Date = new Date(),
): Promise<{ workId: string; title: string; manager: string; departmentId: number; department: string; cells: Record<string, "SUBMITTED" | "MISSING" | "CLOSED" | "NOT_YET"> }[]> {
  const works = await prisma.work.findMany({
    where: { active: true },
    include: {
      manager: { select: { displayName: true } },
      department: { select: { name: true } },
      reports: { where: { isLatest: true }, select: { weekKey: true, status: true } },
    },
    orderBy: { workId: "asc" },
  });
  return works.map((w) => {
    const current = currentWeekKey(now);
    const cells: Record<string, "SUBMITTED" | "MISSING" | "CLOSED" | "NOT_YET"> = {};
    for (const wk of weeks) {
      const latest = w.reports.filter((r) => r.weekKey <= wk).reduce<{ weekKey: string; status: string } | null>(
        (a, r) => (a === null || r.weekKey > a.weekKey ? r : a),
        null,
      );
      if (wk > current || latest === null) cells[wk] = "NOT_YET";
      else if (latest.weekKey === wk) cells[wk] = "SUBMITTED";
      else if (latest.status === "DONE" || latest.status === "CANCELLED") cells[wk] = "CLOSED";
      else cells[wk] = "MISSING";
    }
    return { workId: w.workId, title: w.title, manager: w.manager.displayName, departmentId: w.departmentId, department: w.department.name, cells };
  });
}

export interface ReportVersion {
  reportId: number;
  week: string;
  version: number;
  isLatest: boolean;
  submittedAt: string;
  parsed: ParsedReport;
  warnings: Diagnostic[];
  rawMarkdown: string;
}

/** One report of a work (latest when `reportId` is omitted); null when the work/report is missing or the report belongs to another work. */
export async function getReportVersion(workId: string, reportId?: number): Promise<ReportVersion | null> {
  const r = await prisma.report.findFirst({
    where: reportId === undefined ? { work: { workId }, isLatest: true } : { id: reportId, work: { workId } },
    orderBy: [{ weekKey: "desc" }, { version: "desc" }],
    select: { id: true, weekKey: true, version: true, isLatest: true, submittedAt: true, parsed: true, warnings: true, rawMarkdown: true },
  });
  if (!r) return null;
  return {
    reportId: r.id,
    week: r.weekKey,
    version: r.version,
    isLatest: r.isLatest,
    submittedAt: r.submittedAt.toISOString(),
    parsed: r.parsed as unknown as ParsedReport,
    warnings: (r.warnings ?? []) as unknown as Diagnostic[],
    rawMarkdown: r.rawMarkdown,
  };
}

/** Parse a `?report=` value: positive int within Postgres Int range, else undefined. */
export function parseReportParam(raw: string | null | undefined): number | undefined | "invalid" {
  if (raw === null || raw === undefined || raw === "") return undefined;
  const n = /^\d+$/.test(raw) ? Number(raw) : NaN;
  return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : "invalid";
}
