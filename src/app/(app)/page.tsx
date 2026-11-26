import { getPageUser } from "@/lib/pageUser";
import { OverviewContent } from "@/components/OverviewContent";
import { PageHeader } from "@/components/PageHeader";
import { thaiDateTime } from "@/lib/thaiDate";
import { parseWeekParam, recentWeekKeys } from "@/lib/week";
import { getWeekView } from "@/server/weekView";

export const dynamic = "force-dynamic";

type SP = { week?: string; workstream?: string };

export default async function OverviewPage({ searchParams }: { searchParams: SP }) {
  await getPageUser();
  const now = new Date();
  const week = parseWeekParam(searchParams.week, now);
  const workstream = searchParams.workstream || undefined;
  const view = await getWeekView(week, { workstream }, now);
  // workstream options come from the unfiltered week so the select stays complete
  const all = workstream ? await getWeekView(week, {}, now) : view;
  return (
    <>
      <PageHeader
        title="Action Tracking"
        subtitle="ระบบติดตามแผนงานและผลการดำเนินงาน"
        weeks={recentWeekKeys(now, 8)}
        week={week}
        workstreams={all.byWorkstream.map((w) => w.name)}
        workstream={workstream}
      />
      {view.lastUpdated && <p className="muted small">อัปเดตล่าสุด {thaiDateTime(view.lastUpdated)}</p>}
      <OverviewContent view={view} filtered={!!workstream} unfilteredTotal={all.works.length} clearHref={`/?week=${week}`} />
    </>
  );
}
