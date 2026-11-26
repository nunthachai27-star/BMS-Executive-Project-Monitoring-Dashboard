import { getPageUser } from "@/lib/pageUser";
import { SubmissionGrid, SubmissionLegend } from "@/components/SubmissionGrid";
import { currentWeekKey, previousWeekKey } from "@/lib/week";
import { getSubmissionGrid } from "@/server/weekView";

export const dynamic = "force-dynamic";

export default async function SubmissionsPage({ searchParams }: { searchParams: { department?: string } }) {
  await getPageUser();
  const now = new Date();
  const weeks: string[] = [currentWeekKey(now)];
  while (weeks.length < 8) weeks.push(previousWeekKey(weeks[weeks.length - 1]));
  weeks.reverse(); // oldest -> newest, ending at the current week
  const all = await getSubmissionGrid(weeks, now);
  const depts = [...new Map(all.map((r) => [r.departmentId, r.department])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const dep = searchParams.department && /^\d{1,9}$/.test(searchParams.department) ? Number(searchParams.department) : undefined;
  const rows = dep === undefined ? all : all.filter((r) => r.departmentId === dep);
  return (
    <>
      <header className="page-header">
        <div>
          <h1>สถานะการส่งรายงาน</h1>
          <p className="muted">ตารางงานทั้งหมด ย้อนหลัง 8 สัปดาห์ (สัปดาห์ล่าสุดอยู่ขวาสุด)</p>
        </div>
        <form method="get" className="filters">
          <select name="department" defaultValue={dep === undefined ? "" : String(dep)} aria-label="ฝ่าย" className="hsel">
            <option value="">ทุกฝ่าย</option>
            {depts.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
          <button type="submit" className="btn refresh">กรอง</button>
        </form>
      </header>
      <div className="card">
        <SubmissionLegend />
        {rows.length === 0 ? <p className="muted">ไม่มีงานที่ตรงกับตัวกรอง</p> : <SubmissionGrid weeks={weeks} rows={rows} />}
      </div>
    </>
  );
}
