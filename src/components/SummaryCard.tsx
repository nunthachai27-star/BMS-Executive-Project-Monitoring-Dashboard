import type { Summary } from "@/lib/progress-format";

export function SummaryCard({ summary }: { summary: Summary }) {
  const bullets = [summary.problem, summary.solution, summary.result].filter((s) => s && s.trim());
  return (
    <section className="card" id="summary">
      <h3 className="card-title">สรุปภาพรวม (Summary)</h3>
      <div className="summary-body">
        <ul>
          {bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
        {summary.nextActions.length > 0 && (
          <div className="next-action">
            <strong>Next Action</strong>
            <ul>
              {summary.nextActions.map((a, i) => (
                <li key={i} style={a.done ? { textDecoration: "line-through", opacity: 0.6 } : undefined}>
                  {a.text}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
