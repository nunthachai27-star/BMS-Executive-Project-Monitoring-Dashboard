"use client";
import { ArcElement, Chart as ChartJS, Legend, Tooltip } from "chart.js";
import { Doughnut } from "react-chartjs-2";
import type { WeekView } from "@/server/weekView";
import { NOT_STARTED_COLOR } from "@/lib/rules";

ChartJS.register(ArcElement, Tooltip, Legend);

const SLICES: [keyof WeekView["donut"], string, string][] = [
  ["DONE", "เสร็จแล้ว", "#16a34a"],
  ["IN_PROGRESS", "กำลังดำเนินการ", "#2563eb"],
  ["WAITING_DECISION", "รอตัดสินใจ", "#ca8a04"],
  ["LATE", "ล่าช้า", "#dc2626"],
  ["NOT_STARTED", "ยังไม่ได้ทำ", NOT_STARTED_COLOR],
];

export function StatusDonut({ donut }: { donut: WeekView["donut"] }) {
  return (
    <section className="card donut-card">
      <h2 className="card-title">สัดส่วนสถานะงาน</h2>
      <div className="donut-wrap">
        <Doughnut
          data={{
            labels: SLICES.map((s) => s[1]),
            datasets: [{ data: SLICES.map((s) => donut[s[0]]), backgroundColor: SLICES.map((s) => s[2]) }],
          }}
          options={{ plugins: { legend: { position: "right" } }, cutout: "62%" }}
        />
      </div>
    </section>
  );
}
