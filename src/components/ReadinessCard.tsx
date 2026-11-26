import type { ChecklistItem } from "@/lib/progress-format";
import { ProgressRing } from "@/components/ProgressRing";

export function ReadinessCard({ readiness }: { readiness: { items: ChecklistItem[]; percent: number | null } | null }) {
  if (!readiness) return null;
  const { items, percent } = readiness;
  return (
    <section className="card" id="release">
      <h3 className="card-title">ความพร้อมก่อน Release (Release Readiness)</h3>
      <div className="ready-body">
        <ul className="checklist two-col">
          {items.map((it, i) => (
            <li key={i} className={it.done ? "done" : ""}>
              <span className={`cbox${it.done ? " on" : ""}`} aria-hidden>{it.done ? "✓" : ""}</span>
              {it.text}
            </li>
          ))}
        </ul>
        <ProgressRing value={percent ?? 0} label="Release Readiness" color="#f59e0b" size={120} />
      </div>
    </section>
  );
}
