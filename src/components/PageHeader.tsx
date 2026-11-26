import { formatWeekThai } from "@/lib/week";
import { thaiDateRange } from "@/lib/thaiDate";
import { weekRange } from "@/lib/week";

export function WeekPicker({ weeks, value }: { weeks: string[]; value: string }) {
  const list = weeks.includes(value) ? weeks : [value, ...weeks];
  return (
    <select name="week" defaultValue={value} aria-label="รอบรายงาน" className="hsel">
      {list.map((k) => {
        const r = weekRange(k);
        return (
          <option key={k} value={k}>
            {formatWeekThai(k)} ({thaiDateRange(r.start, r.end)})
          </option>
        );
      })}
    </select>
  );
}

/** Header with title + a plain GET form (works without JS). */
export function PageHeader({
  title,
  subtitle,
  weeks,
  week,
  workstreams,
  workstream,
  hidden,
}: {
  title: string;
  subtitle: string;
  weeks: string[];
  week: string;
  workstreams?: string[];
  workstream?: string;
  hidden?: Record<string, string | undefined>;
}) {
  const wsList = workstreams ? (workstream && !workstreams.includes(workstream) ? [workstream, ...workstreams] : workstreams) : null;
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
      </div>
      <form method="get" className="filters">
        {Object.entries(hidden ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <WeekPicker weeks={weeks} value={week} />
        {wsList && (
          <select name="workstream" defaultValue={workstream ?? ""} aria-label="Workstream" className="hsel">
            <option value="">ทุก Workstream</option>
            {wsList.map((w) => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>
        )}
        <button type="submit" className="btn refresh">↻ รีเฟรช</button>
      </form>
    </header>
  );
}
