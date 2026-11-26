import type { Testing } from "@/lib/progress-format";
import { ProgressRing } from "@/components/ProgressRing";

const r1 = (n: number) => Math.round(n * 10) / 10;

export function TestingCard({ testing }: { testing: Testing | null }) {
  return (
    <section className="card" id="test">
      <h3 className="card-title">ผลการทดสอบ (Testing)</h3>
      {!testing ? (
        <p className="muted">ยังไม่มีข้อมูลการทดสอบ — เพิ่มหัวข้อ ## Testing ในไฟล์ .md</p>
      ) : (
        <div className="test-body">
          <ProgressRing value={testing.passRateOfTotal ?? 0} label="Test Pass Rate" color="#16a34a" size={130} />
          <div>
            <dl className="kv">
              <dt><span className="dot" style={{ background: "#16a34a" }} />Passed</dt><dd>{testing.passed}</dd>
              <dt><span className="dot" style={{ background: "#dc2626" }} />Failed</dt><dd>{testing.failed}</dd>
              <dt><span className="dot" style={{ background: "#f59e0b" }} />Pending</dt><dd>{testing.pending}</dd>
              <dt>/ ทั้งหมด</dt><dd>{testing.total}</dd>
            </dl>
            <p className="muted small">
              {testing.passRate !== null ? `ผ่านจากที่ทดสอบแล้ว ${r1(testing.passRate)}%` : "ผ่านจากที่ทดสอบแล้ว —"}
            </p>
            <p className="muted small">
              {testing.executedRate !== null ? `ทดสอบแล้ว ${r1(testing.executedRate)}%` : "ทดสอบแล้ว —"}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
