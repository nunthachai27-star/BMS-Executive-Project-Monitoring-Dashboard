import { getPageUser } from "@/lib/pageUser";
import { AttentionTable } from "@/components/AttentionTable";
import { DeptSummary } from "@/components/DeptSummary";
import { KpiCards } from "@/components/KpiCards";
import { ManagerSummary } from "@/components/ManagerSummary";
import { emptyKind, EmptyState, NoMatch } from "@/components/OverviewContent";
import { PageHeader } from "@/components/PageHeader";
import { StatusDonut } from "@/components/StatusDonut";
import { parseWeekParam, recentWeekKeys } from "@/lib/week";
import { getWeekView, type WeekFilters } from "@/server/weekView";

export const dynamic = "force-dynamic";

type SP = { week?: string; department?: string; manager?: string };

const toId = (v: string | undefined) => (v && /^\d{1,9}$/.test(v) ? Number(v) : undefined);

export default async function DepartmentsPage({ searchParams }: { searchParams: SP }) {
  await getPageUser();
  const now = new Date();
  const week = parseWeekParam(searchParams.week, now);
  const filters: WeekFilters = { department: toId(searchParams.department), manager: toId(searchParams.manager) };
  const view = await getWeekView(week, filters, now);
  const filtered = filters.department !== undefined || filters.manager !== undefined;
  const unfilteredTotal = filtered && view.works.length === 0 ? (await getWeekView(week, {}, now)).works.length : view.works.length;
  const kind = emptyKind(unfilteredTotal, view.works.length, filtered);
  return (
    <>
      <PageHeader
        title="ภาพรวมรายฝ่าย"
        subtitle="สรุปสถานะงานแยกตามฝ่ายและผู้จัดการ"
        weeks={recentWeekKeys(now, 8)}
        week={week}
        hidden={{ department: searchParams.department, manager: searchParams.manager }}
      />
      {kind === "empty" ? (
        <EmptyState />
      ) : kind === "nomatch" ? (
        <NoMatch href={`/departments?week=${week}`} />
      ) : (
        <>
          <KpiCards kpi={view.kpi} />
          <div className="dept-grid">
            <StatusDonut donut={view.donut} />
            <DeptSummary rows={view.byDepartment} />
            <ManagerSummary rows={view.managers} />
            <AttentionTable rows={view.attention} />
          </div>
        </>
      )}
    </>
  );
}
