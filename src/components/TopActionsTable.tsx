"use client";
import { useState } from "react";
import Link from "next/link";
import type { WorkRow } from "@/server/weekView";
import { thaiShortDate } from "@/lib/thaiDate";
import { HealthPill } from "./HealthPill";
import { ProgressBar, progressColor } from "./ProgressBar";

const LIMIT = 10;

export function TopActionsTable({ works }: { works: WorkRow[] }) {
  const [all, setAll] = useState(false);
  const open = [...works].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.workId.localeCompare(b.workId));
  const shown = all ? open : open.slice(0, LIMIT);
  return (
    <section className="card">
      <div className="card-head">
        <h2 className="card-title">แผนงานสำคัญ (Top Action Items)</h2>
        {open.length > LIMIT && (
          <button type="button" className="linkbtn" aria-expanded={all} onClick={() => setAll((v) => !v)}>
            {all ? "ย่อ" : "ดูทั้งหมด"}
          </button>
        )}
      </div>
      <div className="tscroll">
<table className="table responsive">
        <thead>
          <tr>
            <th>ID</th>
            <th>งาน / โครงการ</th>
            <th>Owner</th>
            <th>ความคืบหน้า</th>
            <th>สถานะ</th>
            <th>กำหนดเสร็จ</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((w) => (
            <tr key={w.workId} data-testid="action-row">
              <td data-label="ID"><Link href={`/works/${w.workId}`}>{w.workId}</Link></td>
              <td data-label="งาน">{w.title}</td>
              <td data-label="Owner">{w.ownerName}</td>
              <td data-label="ความคืบหน้า">
                <div className="prog-cell">
                  <ProgressBar label={`ความคืบหน้า ${w.title} ${w.progress}%`} value={w.progress} color={progressColor(w.progress)} />
                  <span>{w.progress}%</span>
                </div>
              </td>
              <td data-label="สถานะ"><HealthPill health={w.health} /></td>
              <td data-label="กำหนดเสร็จ">{thaiShortDate(w.dueDate)}</td>
            </tr>
          ))}
          {shown.length === 0 && (
            <tr><td colSpan={6} className="muted">ไม่มีงานที่ค้างอยู่</td></tr>
          )}
        </tbody>
      </table>
</div>
    </section>
  );
}
