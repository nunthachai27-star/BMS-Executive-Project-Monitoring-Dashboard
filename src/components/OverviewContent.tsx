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

export type EmptyKind = "none" | "empty" | "nomatch";

/** Which empty state to show: nothing at all in the week beats a filter that matched nothing. */
export function emptyKind(totalUnfiltered: number, totalFiltered: number, filtered: boolean): EmptyKind {
  if (totalFiltered > 0) return "none";
  return totalUnfiltered === 0 || !filtered ? "empty" : "nomatch";
}

export function NoMatch({ href }: { href: string }) {
  return (
    <div className="card empty-state">
      ไม่พบงานตามตัวกรองที่เลือก <Link href={href}>ล้างตัวกรอง</Link>
    </div>
  );
}

export function OverviewContent({
  view,
  filtered = false,
  clearHref = "/",
  unfilteredTotal,
}: {
  view: WeekView;
  filtered?: boolean;
  clearHref?: string;
  unfilteredTotal?: number;
}) {
  const kind = emptyKind(unfilteredTotal ?? view.works.length, view.works.length, filtered);
  if (kind === "empty") return <EmptyState />;
  if (kind === "nomatch") return <NoMatch href={clearHref} />;
  return (
    <>
      <HealthKpiCards health={view.health} />
      <div className="ov-grid">
        <WorkstreamTable rows={view.byWorkstream} />
        <BusinessSection />
        <TopActionsTable works={view.works.filter((w) => w.bucket !== "DONE" && w.bucket !== "EXCLUDED")} />
        <DecisionsPanel decisions={view.decisions} />
      </div>
    </>
  );
}
