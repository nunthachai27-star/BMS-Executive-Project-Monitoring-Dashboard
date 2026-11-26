import type { Issue, Severity } from "@/lib/progress-format";

const IMPACT_CLS: Record<Severity, string> = { CRITICAL: "pill-red", HIGH: "pill-red", MEDIUM: "pill-amber", LOW: "pill-grey" };
const IMPACT_LABEL: Record<Severity, string> = { CRITICAL: "Critical", HIGH: "High", MEDIUM: "Medium", LOW: "Low" };

function List({ items }: { items: Issue[] }) {
  return (
    <ul className="issue-list">
      {items.map((i) => (
        <li key={i.id}>
          <span className="issue-id">{i.id}</span>
          <span className="issue-text">{i.issue}</span>
          {i.status === "BLOCKED" && <span className="pill pill-red">Blocked</span>}
          <span className={`pill ${IMPACT_CLS[i.impact]}`}>{IMPACT_LABEL[i.impact]}</span>
        </li>
      ))}
    </ul>
  );
}

export function IssuesCard({ issues }: { issues: Issue[] }) {
  const open = issues.filter((i) => i.status !== "RESOLVED");
  const resolved = issues.filter((i) => i.status === "RESOLVED");
  return (
    <section className="card" id="issue">
      <h3 className="card-title">ประเด็น / อุปสรรค (Issue &amp; Blocker)</h3>
      {issues.length === 0 && <p className="muted">ไม่มีประเด็น</p>}
      {issues.length > 0 && open.length === 0 && <p className="muted">ไม่มีประเด็นค้างอยู่</p>}
      <List items={open} />
      {resolved.length > 0 && (
        <details className="resolved">
          <summary>แสดงที่แก้แล้ว ({resolved.length})</summary>
          <List items={resolved} />
        </details>
      )}
    </section>
  );
}
