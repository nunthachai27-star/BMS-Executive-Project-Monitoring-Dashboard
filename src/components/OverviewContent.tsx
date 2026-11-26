import Link from "next/link";
import type { WeekView } from "@/server/weekView";
import { HealthKpiCards } from "./HealthKpiCards";
import { WorkstreamTable } from "./WorkstreamTable";
import { BusinessSection } from "./BusinessPlaceholder";
import { TopActionsTable } from "./TopActionsTable";
import { DecisionsPanel } from "./DecisionsPanel";

export function EmptyState() {
  return (
    <div className="card empty-state">
      ยังไม่มีรายงาน — ส่งไฟล์ .md ได้ที่เมนู <Link href="/submit">ส่งรายงาน</Link>
    </div>
  );
}

export function OverviewContent({ view }: { view: WeekView }) {
  if (view.works.length === 0) return <EmptyState />;
  return (
    <>
      <HealthKpiCards health={view.health} />
      <div className="ov-grid">
        <WorkstreamTable rows={view.byWorkstream} />
        <BusinessSection />
        <TopActionsTable works={view.works} />
        <DecisionsPanel decisions={view.decisions} />
      </div>
    </>
  );
}
