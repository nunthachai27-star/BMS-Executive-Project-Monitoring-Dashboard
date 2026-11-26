import type { WeekView } from "@/server/weekView";

export function KpiCards({ kpi }: { kpi: WeekView["kpi"] }) {
  const items: [string, number, string][] = [
    ["งานทั้งหมด", kpi.total, "blue"],
    ["กำลังดำเนินการ", kpi.inProgress, "blue"],
    ["เสร็จแล้ว", kpi.done, "green"],
    ["ยังไม่ได้ทำ", kpi.notStarted, "blue"],
    ["ล่าช้า", kpi.late, "red"],
    ["ความเสี่ยงสูง", kpi.highRisk, "red"],
    ["รอตัดสินใจ", kpi.decisionRequired, "amber"],
    ["ยังไม่ส่งรายงาน", kpi.worksNotSubmitted, "amber"],
  ];
  return (
    <div className="kpi8">
      {items.map(([label, n, tone]) => (
        <div key={label} className="card hkpi">
          <div>
            <div className={`hkpi-label label-${tone}`}>{label}</div>
            <div className="hkpi-n">
              <strong>{n}</strong> <span>งาน</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
