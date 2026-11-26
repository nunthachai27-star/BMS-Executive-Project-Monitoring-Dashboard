import Link from "next/link";
import { formatWeekThai } from "@/lib/week";
import { thaiDateTime } from "@/lib/thaiDate";

export interface HistoryRow {
  week: string;
  version: number;
  progress: number;
  submittedAt: string;
  submittedBy: string;
  reportId: number;
}

/** One point per week (latest version), oldest to newest. */
export function trendPoints(history: HistoryRow[]): { week: string; progress: number }[] {
  const byWeek = new Map<string, HistoryRow>();
  for (const h of history) {
    const cur = byWeek.get(h.week);
    if (!cur || h.version > cur.version) byWeek.set(h.week, h);
  }
  return [...byWeek.values()].sort((a, b) => a.week.localeCompare(b.week)).map((h) => ({ week: h.week, progress: h.progress }));
}

export function Sparkline({ points }: { points: { week: string; progress: number }[] }) {
  if (points.length < 2) return <p className="muted small">ยังมีข้อมูลน้อยเกินกว่าจะแสดงแนวโน้ม</p>;
  const W = 240;
  const H = 48;
  const x = (i: number) => 4 + (i / (points.length - 1)) * (W - 8);
  const y = (v: number) => H - 4 - (Math.max(0, Math.min(100, v)) / 100) * (H - 8);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="แนวโน้มความคืบหน้ารายสัปดาห์" data-testid="sparkline">
      <polyline fill="none" stroke="#2563eb" strokeWidth={2} points={points.map((p, i) => `${x(i)},${y(p.progress)}`).join(" ")} />
      {points.map((p, i) => (
        <circle key={p.week} cx={x(i)} cy={y(p.progress)} r={3} fill="#2563eb">
          <title>{`${formatWeekThai(p.week)}: ${p.progress}%`}</title>
        </circle>
      ))}
    </svg>
  );
}

export function VersionHistory({ workId, history, currentReportId }: { workId: string; history: HistoryRow[]; currentReportId?: number }) {
  return (
    <section className="card" id="history">
      <h3 className="card-title">ประวัติการส่ง (Version History)</h3>
      <Sparkline points={trendPoints(history)} />
      <div className="tscroll">
        <table className="table">
          <thead>
            <tr><th>สัปดาห์</th><th>เวอร์ชัน</th><th>ความคืบหน้า</th><th>ส่งโดย</th><th>ส่งเมื่อ</th></tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.reportId} data-testid="history-row">
                <td>{formatWeekThai(h.week)}</td>
                <td>
                  <Link href={`/works/${workId}?report=${h.reportId}`}>v{h.version}</Link>
                  {h.reportId === currentReportId && <span className="pill pill-blue" style={{ marginLeft: 6 }}>กำลังดู</span>}
                </td>
                <td>{h.progress}%</td>
                <td>{h.submittedBy}</td>
                <td>{thaiDateTime(h.submittedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
