import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getPageUser } from "@/lib/pageUser";
import { ChecklistCard } from "@/components/ChecklistCard";
import { DecisionCard } from "@/components/DecisionCard";
import { DiagnosticsList } from "@/components/DiagnosticsList";
import { FeatureTable } from "@/components/FeatureTable";
import { HealthPill } from "@/components/HealthPill";
import { IssuesCard } from "@/components/IssuesCard";
import { MilestoneStepper } from "@/components/MilestoneStepper";
import { PhaseTimeline } from "@/components/PhaseTimeline";
import { healthColor, ProgressRing } from "@/components/ProgressRing";
import { ReadinessCard } from "@/components/ReadinessCard";
import { SummaryCard } from "@/components/SummaryCard";
import { TestingCard } from "@/components/TestingCard";
import { VersionHistory } from "@/components/VersionHistory";
import type { ParsedReport } from "@/lib/progress-format";
import { displayRisk, displayStatus, kpiBucket, workHealth, type Health } from "@/lib/rules";
import { thaiDateTime, thaiShortDate } from "@/lib/thaiDate";
import { formatWeekThai, todayBangkok } from "@/lib/week";
import { getReportVersion, getWorkDetail, parseReportParam } from "@/server/weekView";

export const dynamic = "force-dynamic";

const SEV = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 } as const;

/** Health of an arbitrary (possibly older) version, using the same rules as the dashboard. */
function healthOf(p: ParsedReport, today: string): Health {
  const status = displayStatus(p.meta.status, p.meta.dueDate, today);
  const open = p.issues.filter((i) => i.status !== "RESOLVED");
  const maxImpact = open.reduce<keyof typeof SEV | null>((a, i) => (a === null || SEV[i.impact] > SEV[a] ? i.impact : a), null);
  return workHealth({
    bucket: kpiBucket(status),
    status,
    risk: displayRisk(p.meta.risk, maxImpact),
    blockedIssues: p.issues.filter((i) => i.status === "BLOCKED").length,
  });
}

export default async function WorkPage({ params, searchParams }: { params: { workId: string }; searchParams: { report?: string } }) {
  await getPageUser();
  const detail = await getWorkDetail(params.workId);
  if (!detail) notFound();
  const rid = parseReportParam(searchParams.report);
  if (rid === "invalid") notFound();
  const version = rid === undefined ? null : await getReportVersion(params.workId, rid);
  if (rid !== undefined && !version) notFound();

  const { work, history } = detail;
  const p: ParsedReport = version ? version.parsed : detail.latest;
  const warnings = version ? version.warnings : detail.warnings;
  const today = todayBangkok(new Date());
  const health = version ? healthOf(p, today) : work.health;
  const submittedAt = version ? version.submittedAt : history[0].submittedAt;
  const reportQs = version ? `?report=${version.reportId}` : "";
  const overall = Math.round(p.progress.overall * 10) / 10;
  const pendingDecisions = p.decisions.filter((d) => d.status === "PENDING" || d.status === "DECIDED");
  const hasExtra = p.preambleMarkdown.trim() !== "" || p.extraSections.length > 0;

  return (
    <>
      {version && (
        <div className="card version-banner" role="status">
          กำลังดูฉบับ {formatWeekThai(version.week)} v{version.version} · <Link href={`/works/${work.workId}`}>กลับไปฉบับล่าสุด</Link>
        </div>
      )}

      <nav className="tabs" aria-label="ส่วนของหน้า">
        <a href="#progress">Progress</a>
        <a href="#feature">Feature</a>
        <a href="#issue">Issue</a>
        <a href="#test">Test</a>
        <a href="#release">Release</a>
        <a href="#docs">เอกสาร (.md)</a>
      </nav>

      <header className="page-header" id="progress">
        <div>
          <div className="muted small">Project Progress (Markdown)</div>
          <h1>{p.meta.title} – Development Progress</h1>
          <p className="muted">ติดตามความคืบหน้างานพัฒนา (จากไฟล์ .md)</p>
        </div>
        <div className="head-actions">
          <span className="chip">อัปเดตล่าสุด: {thaiDateTime(submittedAt)}</span>
          <a className="btn secondary" href={`/works/${work.workId}/raw${reportQs}`} target="_blank" rel="noopener">ดูไฟล์ .md</a>
          <Link className="btn" href={`/submit?work=${encodeURIComponent(work.workId)}`}>ส่งฉบับใหม่</Link>
        </div>
      </header>

      <div className="row row-1">
        <section className="card overall">
          <ProgressRing value={overall} color={healthColor(health)} label="Overall Progress" size={150} />
          <dl className="facts">
            <dt>สถานะโครงการ</dt>
            <dd><HealthPill health={health} /></dd>
            <dt>กำหนด Release</dt>
            <dd>{thaiShortDate(p.meta.dueDate)}</dd>
            <dt>Project Owner</dt>
            <dd>{p.meta.owner}</dd>
            <dt>ทีมพัฒนา</dt>
            <dd>{p.meta.coOwners.length > 0 ? p.meta.coOwners.join(", ") : "—"}</dd>
          </dl>
        </section>
        <section className="card">
          <h3 className="card-title">ความคืบหน้าตามขั้นตอน (Milestone)</h3>
          <MilestoneStepper phases={p.progress.phases} />
        </section>
      </div>

      <div className="row row-2">
        <FeatureTable phases={p.progress.phases} />
        <ChecklistCard title="งานที่กำลังดำเนินการ (This Week)" items={p.thisWeek} id="this-week" />
        <ChecklistCard title="แผนสัปดาห์หน้า (Next Week)" items={p.nextWeek} id="next-week" />
      </div>

      <div className="row row-3">
        <TestingCard testing={p.testing} />
        <IssuesCard issues={p.issues} />
        <ReadinessCard readiness={p.releaseReadiness} />
      </div>

      <div className="row row-4">
        <PhaseTimeline phases={p.progress.phases} dueDate={p.meta.dueDate} today={today} />
        <div className="stack">
          <DecisionCard decisions={pendingDecisions} />
          <SummaryCard summary={p.summary} />
        </div>
      </div>

      {warnings.length > 0 && (
        <section className="card" id="warnings">
          <h3 className="card-title">คำเตือนของไฟล์ที่ส่ง</h3>
          <DiagnosticsList items={warnings} kind="warning" />
        </section>
      )}

      {hasExtra ? (
        <section className="card md-doc" id="docs">
          <h3 className="card-title">เอกสาร (.md)</h3>
          {[p.preambleMarkdown, ...p.extraSections.map((s) => s.markdown)]
            .filter((m) => m.trim() !== "")
            .map((m, i) => (
              <ReactMarkdown
                key={i}
                remarkPlugins={[remarkGfm]}
                skipHtml
                components={{
                  table: ({ children }) => (
                    <div className="tscroll">
                      <table className="table">{children}</table>
                    </div>
                  ),
                }}
              >
                {m}
              </ReactMarkdown>
            ))}
        </section>
      ) : (
        <span id="docs" />
      )}

      <VersionHistory workId={work.workId} history={history} currentReportId={version?.reportId} />
    </>
  );
}
