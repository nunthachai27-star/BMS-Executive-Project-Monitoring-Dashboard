export function ProgressBar({ value, color, label }: { value: number; color?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="pbar" role="progressbar" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className="pbar-fill" style={{ width: `${v}%`, background: color }} />
    </div>
  );
}

export const progressColor = (v: number) => (v >= 80 ? "#16a34a" : v >= 50 ? "#2563eb" : v >= 25 ? "#7c3aed" : "#f59e0b");
