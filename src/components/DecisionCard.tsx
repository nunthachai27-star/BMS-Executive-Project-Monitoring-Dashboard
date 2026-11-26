import type { Decision } from "@/lib/progress-format";
import { thaiShortDate } from "@/lib/thaiDate";

export function DecisionCard({ decisions }: { decisions: Decision[] }) {
  if (decisions.length === 0) return null;
  return (
    <section className="card" id="decisions">
      <h3 className="card-title">ต้องการการตัดสินใจ (Decision Required)</h3>
      <ul className="decision-list">
        {decisions.map((d) => (
          <li key={d.id}>
            <span className="pill pill-blue">{d.id}</span>
            <div className="decision-main">
              <strong>{d.topic}</strong>
              {d.options && <div className="muted small">{d.options}</div>}
            </div>
            <div className="small">
              <div>ผู้ตัดสินใจ: {d.owner}</div>
              <div className="muted">
                {d.status === "DECIDED" ? "ตัดสินใจแล้ว" : "รอตัดสินใจ"}
                {d.due ? ` · ภายใน ${thaiShortDate(d.due)}` : ""}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
