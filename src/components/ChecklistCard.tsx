import type { ChecklistItem } from "@/lib/progress-format";

export function ChecklistCard({ title, items, id }: { title: string; items: ChecklistItem[]; id?: string }) {
  if (items.length === 0) return null;
  return (
    <section className="card" id={id}>
      <h3 className="card-title">{title}</h3>
      <ul className="checklist">
        {items.map((it, i) => (
          <li key={i} className={it.done ? "done" : ""}>
            <span className={`cbox${it.done ? " on" : ""}`} aria-hidden>{it.done ? "✓" : ""}</span>
            {it.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
