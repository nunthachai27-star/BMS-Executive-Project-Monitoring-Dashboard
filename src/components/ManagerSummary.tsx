import Link from "next/link";
import type { WeekView } from "@/server/weekView";

export function ManagerSummary({ rows }: { rows: WeekView["managers"] }) {
  return (
    <section className="card">
      <h2 className="card-title">สรุปรายผู้จัดการ</h2>
      <div className="tscroll">
<table className="table responsive">
        <thead>
          <tr><th>ผู้จัดการ</th><th>ฝ่าย</th><th>งาน</th><th>เสี่ยงสูง</th><th>ยังไม่ทำ</th><th>ส่งรายงาน</th></tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id}>
              <td data-label="ผู้จัดการ"><Link href={`/departments?manager=${m.id}`}>{m.name}</Link></td>
              <td data-label="ฝ่าย">{m.department}</td>
              <td data-label="งาน">{m.total}</td>
              <td data-label="เสี่ยงสูง">{m.risky}</td>
              <td data-label="ยังไม่ทำ">{m.notStarted}</td>
              <td data-label="ส่งรายงาน">{m.reportedAll ? "ครบ" : "ยังไม่ครบ"}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={6} className="muted">ไม่มีข้อมูล</td></tr>}
        </tbody>
      </table>
</div>
    </section>
  );
}
