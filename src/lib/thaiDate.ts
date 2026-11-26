const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

function parts(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return { y: y + 543, m: MONTHS[m - 1], d };
}

/** '2026-12-20' -> '20 ธ.ค. 69' */
export function thaiShortDate(ymd: string): string {
  const p = parts(ymd);
  return `${p.d} ${p.m} ${String(p.y).slice(-2)}`;
}

/** '2026-11-23','2026-11-29' -> '23–29 พ.ย. 2569' */
export function thaiDateRange(start: string, end: string): string {
  const a = parts(start);
  const b = parts(end);
  if (a.y === b.y && a.m === b.m) return `${a.d}–${b.d} ${a.m} ${a.y}`;
  if (a.y === b.y) return `${a.d} ${a.m} – ${b.d} ${b.m} ${a.y}`;
  return `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}`;
}

/** ISO instant -> '26 พ.ย. 69 10:30' in Asia/Bangkok */
export function thaiDateTime(iso: string): string {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const g = (t: string) => f.find((x) => x.type === t)!.value;
  return `${thaiShortDate(`${g("year")}-${g("month")}-${g("day")}`)} ${g("hour")}:${g("minute")}`;
}
