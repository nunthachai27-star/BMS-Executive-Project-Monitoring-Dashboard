"use client";
import { useRef, useState } from "react";
import { DiagnosticsList, type DiagnosticItem } from "@/components/DiagnosticsList";
import { formatWeekThai } from "@/lib/week";

type Result = {
  accepted: boolean;
  file: string;
  work_id: string | null;
  week: string | null;
  version: number | null;
  reportId: number | null;
  progress: { overall: number; declared: number | null; phases: { name: string; computed: number; declared: number | null; selfAssessed: boolean }[] } | null;
  errors: DiagnosticItem[];
  warnings: DiagnosticItem[];
};

const MAX_FILES = 20;
const MAX_BYTES = 1024 * 1024;

function httpMessage(status: number): string {
  if (status === 401) return "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่";
  if (status === 403) return "คุณไม่มีสิทธิ์ส่งรายงาน";
  if (status === 413) return "ไฟล์ใหญ่เกินกำหนด";
  if (status === 415) return "ชนิดไฟล์ไม่รองรับ ส่งได้เฉพาะไฟล์ .md";
  if (status === 429) return "ส่งบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่";
  return `เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ (${status}) กรุณาลองใหม่`;
}

function weekLabel(w: string | null) {
  if (!w) return "—";
  try {
    return formatWeekThai(w);
  } catch {
    return w;
  }
}

export function SubmitDropzone({ workHint }: { workHint?: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [results, setResults] = useState<Result[] | null>(null);
  const [final, setFinal] = useState<Result[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function post(list: File[], dry: boolean): Promise<Result[]> {
    const fd = new FormData();
    for (const f of list) fd.append("files", f);
    let res: Response;
    try {
      res = await fetch(dry ? "/api/reports?dry_run=1" : "/api/reports", { method: "POST", body: fd });
    } catch {
      throw new Error("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบเครือข่ายแล้วลองใหม่");
    }
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.results) throw new Error(httpMessage(res.status));
    return body.results as Result[];
  }

  async function pick(list: File[]) {
    setMsg(null);
    setResults(null);
    setFinal(null);
    if (list.length === 0) return;
    if (list.length > MAX_FILES) return setMsg(`ส่งได้ไม่เกิน ${MAX_FILES} ไฟล์ต่อครั้ง`);
    const notMd = list.find((f) => !f.name.toLowerCase().endsWith(".md"));
    if (notMd) return setMsg(`รับเฉพาะไฟล์ .md เท่านั้น (${notMd.name})`);
    const big = list.find((f) => f.size > MAX_BYTES);
    if (big) return setMsg(`ไฟล์ ${big.name} ใหญ่เกิน 1 MB`);
    setFiles(list);
    setBusy(true);
    try {
      setResults(await post(list, true));
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const okFiles = results ? files.filter((f) => results.find((r) => r.file === f.name)?.accepted) : [];

  async function confirm() {
    setBusy(true);
    setMsg(null);
    try {
      setFinal(await post(okFiles, false));
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {workHint && <div className="card" style={{ background: "#dbeafe", color: "#1d4ed8" }}>กำลังส่งฉบับใหม่ของงาน {workHint}</div>}
      <div
        className="card"
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          pick(Array.from(e.dataTransfer.files));
        }}
        style={{ border: `2px dashed ${drag ? "#1d4ed8" : "#9ca3af"}`, textAlign: "center", padding: 32 }}
      >
        <p>ลากไฟล์ .md มาวางที่นี่ หรือ</p>
        <button type="button" className="btn secondary" onClick={() => inputRef.current?.click()}>
          เลือกไฟล์
        </button>
        <input
          ref={inputRef}
          data-testid="file-input"
          type="file"
          multiple
          accept=".md"
          hidden
          onChange={(e) => {
            const list = Array.from(e.target.files ?? []);
            e.target.value = "";
            pick(list);
          }}
        />
        <p className="muted small">สูงสุด 20 ไฟล์, ไฟล์ละไม่เกิน 1 MB</p>
      </div>
      {busy && <p className="muted">กำลังประมวลผล…</p>}
      {msg && (
        <div className="card" role="alert" style={{ background: "#fee2e2", color: "#b91c1c" }}>
          {msg}
        </div>
      )}

      {results && !final && (
        <>
          {results.map((r, i) => (
            <div className="card" key={`${r.file}-${i}`}>
              <div className="card-head">
                <strong>{r.file}</strong>
                <span className={`pill ${r.accepted ? "pill-green" : "pill-red"}`}>{r.accepted ? "ผ่านการตรวจ" : "มีข้อผิดพลาด"}</span>
              </div>
              <p className="muted small">
                งาน {r.work_id ?? "—"} · {weekLabel(r.week)}
                {r.progress && (
                  <>
                    {" "}
                    · ความคืบหน้า {r.progress.overall}% (ที่ระบุ {r.progress.declared ?? "—"}%)
                  </>
                )}
              </p>
              {workHint && r.work_id && r.work_id !== workHint && (
                <div style={{ background: "#fef3c7", color: "#b45309", borderRadius: 6, padding: "4px 10px", fontSize: 13 }}>
                  ไฟล์นี้ไม่ตรงกับงาน {workHint} (work_id: {r.work_id})
                </div>
              )}
              {r.progress && (
                <div className="tscroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Phase</th>
                        <th>คำนวณ</th>
                        <th>ที่ระบุ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.progress.phases.map((p) => (
                        <tr key={p.name}>
                          <td>{p.name}</td>
                          <td>{p.computed}%</td>
                          <td>
                            {p.declared == null ? "—" : `${p.declared}%`}
                            {p.selfAssessed ? " (ประเมินเอง)" : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <DiagnosticsList kind="error" items={r.errors} />
              <DiagnosticsList kind="warning" items={r.warnings} />
            </div>
          ))}
          <div>
            <button type="button" className="btn" disabled={busy || okFiles.length === 0} onClick={confirm}>
              {`ยืนยันส่ง (${okFiles.length} ไฟล์)`}
            </button>
          </div>
        </>
      )}

      {final && (
        <div className="card">
          <h3 className="card-title">
            {final.every((r) => r.accepted)
              ? "ส่งรายงานเรียบร้อย"
              : final.some((r) => r.accepted)
                ? `ส่งได้ ${final.filter((r) => r.accepted).length} จาก ${final.length} ไฟล์`
                : "ส่งไม่สำเร็จ"}
          </h3>
          <ul>
            {final.map((r, i) => (
              <li key={i}>
                {r.file} —{" "}
                {r.accepted ? (
                  <>
                    ฉบับที่ {r.version}
                    {r.work_id && (
                      <>
                        {" "}
                        · <a href={`/works/${r.work_id}`}>เปิดหน้าโครงการ</a>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    ไม่สำเร็จ
                    <DiagnosticsList kind="error" items={r.errors} />
                  </>
                )}
              </li>
            ))}
          </ul>
          <a href="/">กลับไปหน้าภาพรวม</a>
        </div>
      )}
    </div>
  );
}
