import { requireUser, HttpError } from "@/lib/session";
import { withErrors } from "@/lib/http";
import { currentWeekKey } from "@/lib/week";
import { getWeekView, type WeekFilters } from "@/server/weekView";
import type { KpiBucket } from "@/lib/rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKETS = ["NOT_STARTED", "IN_PROGRESS", "WAITING_DECISION", "DONE", "LATE"];

function intParam(v: string | null, name: string): number | undefined {
  if (v === null || v === "") return undefined;
  if (!/^\d+$/.test(v) || Number(v) >= 2 ** 31) throw new HttpError(400, `invalid ${name}`);
  return Number(v);
}

export const GET = withErrors(async (req: Request) => {
  await requireUser(req);
  const now = new Date();
  const q = new URL(req.url).searchParams;
  const weekRaw = q.get("week");
  let week = currentWeekKey(now);
  if (weekRaw) {
    const m = /^(\d{4})-W(\d{2})$/.exec(weekRaw);
    if (!m || Number(m[2]) < 1 || Number(m[2]) > 53) throw new HttpError(400, "invalid week: use YYYY-Www, e.g. 2026-W48");
    week = weekRaw;
  }
  const filters: WeekFilters = {
    department: intParam(q.get("department"), "department"),
    manager: intParam(q.get("manager"), "manager"),
  };
  const workstream = q.get("workstream");
  if (workstream) {
    if (workstream.length > 100) throw new HttpError(400, "invalid workstream");
    filters.workstream = workstream;
  }
  const status = q.get("status");
  if (status) {
    if (!BUCKETS.includes(status)) throw new HttpError(400, "invalid status");
    filters.status = status as KpiBucket;
  }
  return Response.json(await getWeekView(week, filters, now));
});
