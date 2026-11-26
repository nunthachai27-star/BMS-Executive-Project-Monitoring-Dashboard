import Link from "next/link";
import type { WeekView } from "@/server/weekView";
import { thaiShortDate } from "@/lib/thaiDate";

export function DecisionsPanel({ decisions }: { decisions: WeekView["decisions"] }) {
  return (
    <section className="card">
      <h2 className="card-title decisions-title">ประเด็นที่ต้องการการตัดสินใจ ({decisions.length} เรื่อง)</h2>
      {decisions.length === 0 && <p className="muted">ไม่มีเรื่องรอตัดสินใจ</p>}
      <ul className="dec-list">
        {decisions.map((d) => (
          <li key={`${d.workId}-${d.id}`} className={d.overdue ? "overdue" : ""}>
            <div>
              <div className="dec-topic">{d.topic}</div>
              <div className="muted small">
                {d.title}
                {d.due ? ` · กำหนด ${thaiShortDate(d.due)}` : ""}
                {d.overdue ? " · เกินกำหนด" : ""}
              </div>
            </div>
            <Link className="btn secondary" aria-label={`พิจารณา: ${d.topic}`} href={`/works/${d.workId}#decisions`}>
              พิจารณา
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
