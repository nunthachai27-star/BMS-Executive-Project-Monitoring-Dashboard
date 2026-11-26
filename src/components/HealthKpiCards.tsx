import type { WeekView } from "@/server/weekView";

const pct = (n: number, total: number) => (total === 0 ? "0.0" : ((n / total) * 100).toFixed(1));

export function HealthKpiCards({ health }: { health: WeekView["health"] }) {
  const cards = [
    { label: "งานทั้งหมด", n: health.total, color: "blue", icon: "▤", showPct: false },
    { label: "เสร็จแล้ว", n: health.done, color: "green", icon: "✓", showPct: true },
    { label: "On Track", n: health.onTrack, color: "blue", icon: "◎", showPct: true },
    { label: "At Risk", n: health.atRisk, color: "amber", icon: "!", showPct: true },
    { label: "Blocked", n: health.blocked, color: "red", icon: "●", showPct: true },
  ];
  return (
    <div className="kpi5">
      {cards.map((c) => (
        <div key={c.label} className="card hkpi">
          <span className={`hkpi-icon tone-${c.color}`} aria-hidden>
            {c.icon}
          </span>
          <div>
            <div className={`hkpi-label label-${c.color}`}>{c.label}</div>
            <div className="hkpi-n">
              <strong>{c.n}</strong> <span>งาน</span>
            </div>
            {!c.showPct && <div className="muted small">ยังไม่เริ่ม {health.notStarted} งาน</div>}
            {c.showPct && <div className="muted small">({pct(c.n, health.total)}%)</div>}
          </div>
        </div>
      ))}
    </div>
  );
}
