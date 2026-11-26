export type DiagnosticItem = { line: number | null; code: string; message: string };

export function DiagnosticsList({ items, kind }: { items: DiagnosticItem[]; kind: "error" | "warning" }) {
  if (items.length === 0) return null;
  const color = kind === "error" ? "#b91c1c" : "#b45309";
  const bg = kind === "error" ? "#fee2e2" : "#fef3c7";
  return (
    <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "grid", gap: 4 }}>
      {items.map((d, i) => (
        <li key={i} style={{ background: bg, color, borderRadius: 6, padding: "4px 10px", fontSize: 13 }}>
          <strong>{d.line == null ? "—" : `บรรทัด ${d.line}`}</strong> <span>{d.message}</span>
        </li>
      ))}
    </ul>
  );
}
