import type { PhaseResult } from "@/lib/progress-format/phases";
import type { ModuleStatus } from "@/lib/progress-format";
import { ProgressBar, progressColor } from "@/components/ProgressBar";

export const MODULE_LABEL: Record<ModuleStatus, string> = {
  ON_TRACK: "On Track",
  AT_RISK: "At Risk",
  IN_PROGRESS: "In Progress",
  BLOCKED: "Blocked",
  DONE: "Done",
  NOT_STARTED: "Not Started",
};
const CLS: Record<ModuleStatus, string> = {
  ON_TRACK: "pill-green",
  AT_RISK: "pill-amber",
  IN_PROGRESS: "pill-blue",
  BLOCKED: "pill-red",
  DONE: "pill-green",
  NOT_STARTED: "pill-grey",
};

export function FeatureTable({ phases }: { phases: PhaseResult[] }) {
  const mods = phases.flatMap((p) => p.modules.filter((m) => m.name).map((m) => ({ ...m, phase: p.name })));
  return (
    <section className="card" id="feature">
      <h3 className="card-title">ความคืบหน้ารายฟีเจอร์ (Feature Progress)</h3>
      {mods.length === 0 ? (
        <p className="muted">ยังไม่มีรายฟีเจอร์ — แบ่งงานในแต่ละ Phase ด้วยหัวข้อ ### ชื่อฟีเจอร์ เพื่อแสดงตารางนี้</p>
      ) : (
        <div className="tscroll">
          <table className="table">
            <thead>
              <tr><th>#</th><th>Feature / งานพัฒนา</th><th>Progress</th><th>Status</th></tr>
            </thead>
            <tbody>
              {mods.map((m, i) => {
                const pct = m.total === 0 ? 0 : Math.round((m.done / m.total) * 1000) / 10;
                return (
                  <tr key={`${m.phase}-${i}`} data-testid="feature-row">
                    <td>{i + 1}</td>
                    <td>{m.name}</td>
                    <td style={{ minWidth: 150 }}>
                      <div className="fprog">
                        <ProgressBar value={pct} color={progressColor(pct)} label={m.name ?? ""} />
                        <span>{pct}%</span>
                      </div>
                    </td>
                    <td><span className={`pill ${CLS[m.status]}`}>{MODULE_LABEL[m.status]}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
