/** A calendar date as "YYYY-MM-DD". No time, no time zone. */
export type ISODate = string;

const MS_PER_DAY = 86_400_000;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(value: unknown): value is ISODate {
  return typeof value === 'string' && ISO_RE.test(value) && !Number.isNaN(toDayNum(value));
}

/** Days since 1970-01-01 (UTC based, so no DST surprises). */
export function toDayNum(d: ISODate): number {
  const [y, m, day] = d.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, day) / MS_PER_DAY);
}

export function fromDayNum(n: number): ISODate {
  return new Date(n * MS_PER_DAY).toISOString().slice(0, 10);
}

export function addDays(d: ISODate, days: number): ISODate {
  return fromDayNum(toDayNum(d) + days);
}

export function yearOf(d: ISODate): number {
  return Number(d.slice(0, 4));
}

export function monthOf(d: ISODate): number {
  return Number(d.slice(5, 7));
}

export function todayISO(): ISODate {
  const t = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}

function toUTCDate(d: ISODate): Date {
  return new Date(toDayNum(d) * MS_PER_DAY);
}

/** "Mon 3 Mar 2027" */
export function formatDate(d: ISODate, withWeekday = true): string {
  return toUTCDate(d).toLocaleDateString('en-GB', {
    weekday: withWeekday ? 'short' : undefined,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "3 Mar" */
function formatDayMonth(d: ISODate): string {
  return toUTCDate(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** "Mon 3 Mar 2027" or "3 Mar – 7 Mar 2027" or "30 Dec 2027 – 2 Jan 2028" */
export function formatRange(start: ISODate, end: ISODate): string {
  if (start === end) return formatDate(start);
  if (yearOf(start) === yearOf(end)) return `${formatDayMonth(start)} – ${formatDate(end, false)}`;
  return `${formatDate(start, false)} – ${formatDate(end, false)}`;
}
