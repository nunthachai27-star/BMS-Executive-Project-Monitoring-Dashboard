import type { PhaseResult } from "@/lib/progress-format/phases";

const DAY = 86_400_000;
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

const dayNum = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
};

export interface TimelineLayout {
  start: string;
  end: string;
  months: { label: string; leftPct: number; widthPct: number }[];
  bars: { name: string; start: string; end: string; leftPct: number; widthPct: number; progress: number }[];
  /** null when today lies outside the range */
  todayPct: number | null;
  releasePct: number;
}

/** Pure Gantt geometry. Range = min(start)..max(dueDate, end); each day is 1/N of the width. Null when no phase has dates. */
export function timelineLayout(phases: PhaseResult[], dueDate: string, today: string): TimelineLayout | null {
  const dated = phases
    .map((p) => {
      const start = p.start ?? p.end;
      const end = p.end ?? p.start;
      return start && end ? { p, start: start <= end ? start : end, end: start <= end ? end : start } : null;
    })
    .filter((x): x is { p: PhaseResult; start: string; end: string } => x !== null);
  if (dated.length === 0) return null;

  const min = dated.reduce((a, d) => (d.start < a ? d.start : a), dueDate < dated[0].start ? dueDate : dated[0].start);
  const max = [dueDate, ...dated.map((d) => d.end)].reduce((a, b) => (b > a ? b : a));
  const lo = dayNum(min);
  const total = dayNum(max) - lo + 1;
  const pct = (n: number) => Math.max(0, Math.min(100, (n / total) * 100));

  const months: TimelineLayout["months"] = [];
  const [y0, m0] = min.split("-").map(Number);
  const [y1, m1] = max.split("-").map(Number);
  for (let y = y0, m = m0; y < y1 || (y === y1 && m <= m1); m === 12 ? (y++, (m = 1)) : m++) {
    const first = Math.max(lo, dayNum(`${y}-${String(m).padStart(2, "0")}-01`));
    const nextFirst = dayNum(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`);
    const last = Math.min(lo + total, nextFirst);
    months.push({ label: `${MONTHS[m - 1]} ${y + 543}`, leftPct: pct(first - lo), widthPct: pct(last - first) });
  }

  const t = dayNum(today) - lo;
  return {
    start: min,
    end: max,
    months,
    bars: dated.map((d) => ({
      name: d.p.name,
      start: d.start,
      end: d.end,
      leftPct: pct(dayNum(d.start) - lo),
      widthPct: pct(dayNum(d.end) - dayNum(d.start) + 1),
      progress: Math.round(d.p.computed * 10) / 10,
    })),
    todayPct: t >= 0 && t < total ? pct(t) : null,
    releasePct: pct(dayNum(dueDate) - lo + 0.5),
  };
}
