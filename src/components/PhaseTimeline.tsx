import type { PhaseResult } from "@/lib/progress-format/phases";
import { timelineLayout } from "@/lib/timeline";
import { thaiShortDate } from "@/lib/thaiDate";

export function PhaseTimeline({ phases, dueDate, today }: { phases: PhaseResult[]; dueDate: string; today: string }) {
  const layout = timelineLayout(phases, dueDate, today);
  const undated = phases.filter((p) => !p.start && !p.end);
  return (
    <section className="card" id="timeline">
      <h3 className="card-title">แผน Timeline (แบบย่อ)</h3>
      {!layout ? (
        <p className="muted">เพิ่มคอลัมน์ Start/End ในตาราง Phases เพื่อแสดง Timeline</p>
      ) : (
        <div className="tscroll">
          <div className="gantt">
            <div className="gantt-head">
              <div className="gantt-name" />
              <div className="gantt-months">
                {layout.months.map((m) => (
                  <div key={m.label} className="gantt-month" style={{ left: `${m.leftPct}%`, width: `${m.widthPct}%` }}>
                    {m.label}
                  </div>
                ))}
              </div>
            </div>
            <div className="gantt-rows">
              {layout.bars.map((b) => (
                <div key={b.name} className="gantt-row">
                  <div className="gantt-name">{b.name}</div>
                  <div className="gantt-track">
                    <div
                      data-testid="gantt-bar"
                      className="gantt-bar"
                      style={{ left: `${b.leftPct}%`, width: `${b.widthPct}%` }}
                      title={`${b.name}: ${thaiShortDate(b.start)} – ${thaiShortDate(b.end)}`}
                    >
                      <span>{b.progress}%</span>
                    </div>
                  </div>
                </div>
              ))}
              <div className="gantt-overlay">
                <div className="gantt-name" />
                <div className="gantt-track">
                  {layout.todayPct !== null && (
                    <div className="gantt-today" style={{ left: `${layout.todayPct}%` }}>
                      <span>วันนี้ {thaiShortDate(today)}</span>
                    </div>
                  )}
                  <div className="gantt-release" style={{ left: `${layout.releasePct}%` }}>
                    <span>★ Release {thaiShortDate(dueDate)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {layout && undated.length > 0 && (
        <p className="muted small">
          <strong>ไม่ได้ระบุช่วงเวลา</strong>: {undated.map((p) => p.name).join(", ")}
        </p>
      )}
    </section>
  );
}
