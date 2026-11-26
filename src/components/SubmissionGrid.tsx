import Link from "next/link";
import { formatWeekThai } from "@/lib/week";

export type Cell = "SUBMITTED" | "MISSING" | "CLOSED" | "NOT_YET";
export interface GridRow {
  workId: string;
  title: string;
  manager: string;
  cells: Record<string, Cell>;
}

const SYMBOL: Record<Cell, { text: string; cls: string; label: string }> = {
  SUBMITTED: { text: "✔", cls: "cell-ok", label: "ส่งแล้ว" },
  MISSING: { text: "✘", cls: "cell-miss", label: "ยังไม่ส่ง" },
  CLOSED: { text: "ปิดแล้ว", cls: "cell-closed", label: "ปิดงานแล้ว" },
  NOT_YET: { text: "—", cls: "cell-na", label: "ยังไม่ถึงรอบ" },
};

export function SubmissionLegend() {
  return (
    <p className="muted small">
      {(Object.keys(SYMBOL) as Cell[]).map((k) => (
        <span key={k} style={{ marginRight: 16 }}>
          <strong className={SYMBOL[k].cls}>{SYMBOL[k].text}</strong> = {SYMBOL[k].label}
        </span>
      ))}
    </p>
  );
}

export function SubmissionGrid({ weeks, rows }: { weeks: string[]; rows: GridRow[] }) {
  return (
    <div className="tscroll">
      <table className="table grid-table">
        <thead>
          <tr>
            <th>งาน</th>
            <th>ผู้จัดการ</th>
            {weeks.map((w) => (
              <th key={w} style={{ textAlign: "center" }}>
                {w.slice(5)}
                <div className="muted small">{formatWeekThai(w)}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.workId} data-testid="grid-row">
              <td>
                <Link href={`/works/${r.workId}`}>{r.title}</Link>
                <div className="muted small">{r.workId}</div>
              </td>
              <td>{r.manager}</td>
              {weeks.map((w) => {
                const s = SYMBOL[r.cells[w] ?? "NOT_YET"];
                return (
                  <td key={w} style={{ textAlign: "center" }} title={s.label} className={s.cls}>
                    {s.text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
