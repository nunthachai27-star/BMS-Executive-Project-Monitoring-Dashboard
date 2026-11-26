// ISO week helpers. Pure; all arithmetic on UTC dates.
const DAY = 86_400_000;

function parseYmd(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function mondayOfWeek1(year: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dow = (jan4.getUTCDay() + 6) % 7; // Mon=0
  return new Date(jan4.getTime() - dow * DAY);
}

function parseKey(key: string): { year: number; week: number } {
  const m = /^(\d{4})-W(\d{2})$/.exec(key);
  if (!m) throw new Error(`Invalid week key: ${key}`);
  return { year: Number(m[1]), week: Number(m[2]) };
}

export function weekKeyOf(date: string): string {
  const d = parseYmd(date);
  const dow = (d.getUTCDay() + 6) % 7;
  const thursday = new Date(d.getTime() - dow * DAY + 3 * DAY);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - mondayOfWeek1(year).getTime()) / (7 * DAY)) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

export function todayBangkok(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);
}

export function currentWeekKey(now: Date): string {
  return weekKeyOf(todayBangkok(now));
}

export function weekRange(key: string): { start: string; end: string } {
  const { year, week } = parseKey(key);
  const start = new Date(mondayOfWeek1(year).getTime() + (week - 1) * 7 * DAY);
  return { start: ymd(start), end: ymd(new Date(start.getTime() + 6 * DAY)) };
}

export function previousWeekKey(key: string): string {
  const { start } = weekRange(key);
  return weekKeyOf(ymd(new Date(parseYmd(start).getTime() - DAY)));
}

export function formatWeekThai(key: string): string {
  const { year, week } = parseKey(key);
  return `สัปดาห์ที่ ${week} / ${year + 543}`;
}

/** Current week key followed by the previous (n - 1) weeks, newest first. */
export function recentWeekKeys(now: Date, n: number): string[] {
  const keys = [currentWeekKey(now)];
  while (keys.length < n) keys.push(previousWeekKey(keys[keys.length - 1]));
  return keys;
}

/** Valid ISO week key from user input, else the current week. */
export function parseWeekParam(raw: string | undefined, now: Date): string {
  const m = raw ? /^(\d{4})-W(\d{2})$/.exec(raw) : null;
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 53 ? raw! : currentWeekKey(now);
}
