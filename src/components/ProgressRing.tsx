export function ProgressRing({
  value,
  color = "#16a34a",
  label,
  size = 120,
  stroke = 14,
}: {
  value: number | null;
  color?: string;
  label?: string;
  size?: number;
  stroke?: number;
}) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const text = value === null ? "—" : `${Math.round(v * 10) / 10}%`;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`${label ?? "progress"} ${text}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring-text">
        <strong style={{ fontSize: size / 4.5 }}>{text}</strong>
        {label && <span>{label}</span>}
      </div>
    </div>
  );
}

export const healthColor = (h: string) =>
  h === "DONE" || h === "ON_TRACK" ? "#16a34a" : h === "AT_RISK" ? "#f59e0b" : h === "BLOCKED" ? "#dc2626" : "#9ca3af";
