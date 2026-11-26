import type { WeekView } from "@/server/weekView";
import { ProgressBar, progressColor } from "./ProgressBar";

export function WorkstreamTable({ rows }: { rows: WeekView["byWorkstream"] }) {
  return (
    <section className="card">
      <h2 className="card-title">ภาพรวมผลการดำเนินงานตาม Workstream</h2>
      <div className="ws-head muted small">
        <span />
        <span />
        <span />
        <span className="ws-counts">
          <span><i className="dot d-green" /> สำเร็จ</span>
          <span><i className="dot d-blue" /> ปกติ</span>
          <span><i className="dot d-amber" /> เสี่ยง</span>
          <span><i className="dot d-red" /> ล่าช้า</span>
        </span>
      </div>
      {rows.length === 0 && <p className="muted">ไม่มีข้อมูล</p>}
      {rows.map((r) => (
        <div key={r.name} className="ws-row" data-testid="ws-row">
          <strong className="ws-name">{r.name}</strong>
          <ProgressBar label={`ความคืบหน้า ${r.name} ${r.avgProgress}%`} value={r.avgProgress} color={progressColor(r.avgProgress)} />
          <span className="ws-pct">{r.avgProgress}%</span>
          <span className="ws-counts">
            <span><i className="dot d-green" /> {r.done}</span>
            <span><i className="dot d-blue" /> {r.normal}</span>
            <span><i className="dot d-amber" /> {r.risk}</span>
            <span><i className="dot d-red" /> {r.late}</span>
          </span>
        </div>
      ))}
    </section>
  );
}
