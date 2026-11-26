import Link from "next/link";
import type { WeekView } from "@/server/weekView";
import { DEPT_STATUS_LABEL_TH, type DeptStatus } from "@/lib/rules";

const CLS: Record<DeptStatus, string> = { URGENT: "pill-red", FOLLOW_UP: "pill-amber", WATCH: "pill-blue", NORMAL: "pill-green" };

export function DeptSummary({ rows }: { rows: WeekView["byDepartment"] }) {
  return (
    <section className="card">
      <h2 className="card-title">สรุปรายฝ่าย</h2>
      <div className="tscroll">
<table className="table responsive">
        <thead>
          <tr><th>ฝ่าย</th><th>ทั้งหมด</th><th>กำลังทำ</th><th>ยังไม่ทำ</th><th>เสี่ยงสูง</th><th>ล่าช้า</th><th>สถานะ</th></tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id}>
              <td data-label="ฝ่าย"><Link href={`/departments?department=${d.id}`}>{d.name}</Link></td>
              <td data-label="ทั้งหมด">{d.total}</td>
              <td data-label="กำลังทำ">{d.inProgress}</td>
              <td data-label="ยังไม่ทำ">{d.notStarted}</td>
              <td data-label="เสี่ยงสูง">{d.highRisk}</td>
              <td data-label="ล่าช้า">{d.late}</td>
              <td data-label="สถานะ"><span className={`pill ${CLS[d.status]}`}>{DEPT_STATUS_LABEL_TH[d.status]}</span></td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={7} className="muted">ไม่มีข้อมูล</td></tr>}
        </tbody>
      </table>
</div>
    </section>
  );
}
