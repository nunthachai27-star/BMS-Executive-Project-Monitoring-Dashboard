import Link from "next/link";
import type { WorkRow } from "@/server/weekView";
import { RISK_COLOR, STATUS_LABEL_TH } from "@/lib/rules";
import { thaiShortDate } from "@/lib/thaiDate";

export function AttentionTable({ rows }: { rows: WorkRow[] }) {
  return (
    <section className="card">
      <h2 className="card-title">งานที่ต้องให้ความสนใจ ({rows.length})</h2>
      <div className="tscroll">
<table className="table responsive">
        <thead>
          <tr><th>ID</th><th>งาน</th><th>ฝ่าย</th><th>สถานะ</th><th>ความเสี่ยง</th><th>กำหนดเสร็จ</th></tr>
        </thead>
        <tbody>
          {rows.map((w) => (
            <tr key={w.workId}>
              <td data-label="ID"><Link href={`/works/${w.workId}`}>{w.workId}</Link></td>
              <td data-label="งาน">{w.title}</td>
              <td data-label="ฝ่าย">{w.department.name}</td>
              <td data-label="สถานะ">{STATUS_LABEL_TH[w.status]}</td>
              <td data-label="ความเสี่ยง"><span style={{ color: RISK_COLOR[w.risk], fontWeight: 600 }}>{w.risk}</span></td>
              <td data-label="กำหนดเสร็จ">{thaiShortDate(w.dueDate)}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={6} className="muted">ไม่มีงานที่ต้องติดตาม</td></tr>}
        </tbody>
      </table>
</div>
    </section>
  );
}
