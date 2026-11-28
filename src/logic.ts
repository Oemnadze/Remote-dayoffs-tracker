import { type ISODate, formatDate, fromDayNum, monthOf, toDayNum, yearOf } from './dates';

/** All the policy numbers. Editable in Settings; these are the defaults. */
export interface Rules {
  /** Day-off balances are tracked from this calendar year on. */
  firstYear: number;
  /** Regular days carried into the first tracked year. */
  firstYearCarryover: number;
  /** Regular days per year, accrued in 12 equal parts on the 1st of each month. */
  regularPerYear: number;
  /** Floating days per year, all available from 1 Jan, never carried over. */
  floatingPerYear: number;
  /** Sick days per year, all available from 1 Jan, never carried over. */
  sickPerYear: number;
  /** At most this many unused regular days move to the next year. */
  maxCarryover: number;
  /** The accrued regular balance may go down to −maxDeficit, not below. */
  maxDeficit: number;
  /** Remote days: rolling window length in days (window includes the date itself). */
  remoteWindowDays: number;
  /** Remote days allowed in any rolling window. */
  remoteLimit: number;
}

export const DEFAULT_RULES: Readonly<Rules> = Object.freeze({
  firstYear: 2027,
  firstYearCarryover: 1,
  regularPerYear: 25,
  floatingPerYear: 1,
  sickPerYear: 10,
  maxCarryover: 5,
  maxDeficit: 10,
  remoteWindowDays: 365,
  remoteLimit: 30,
});

export type DayOffType = 'regular' | 'floating' | 'sick';
export const DAY_OFF_TYPES: DayOffType[] = ['regular', 'floating', 'sick'];
export const TYPE_LABEL: Record<DayOffType, string> = {
  regular: 'Regular',
  floating: 'Floating',
  sick: 'Sick',
};

export interface DayOff {
  id: string;
  type: DayOffType;
  start: ISODate;
  /** Inclusive. Equal to start for single days and half days. */
  end: ISODate;
  /** Half day (only for single-day entries). */
  half: boolean;
  note?: string;
}

export interface Remote {
  id: string;
  country: string;
  start: ISODate;
  /** Inclusive. */
  end: ISODate;
  note?: string;
}

export interface AppData {
  version: 1;
  settings: Rules;
  dayOffs: DayOff[];
  remotes: Remote[];
}

const EPS = 1e-9;

/** Round to 2 decimals for display, avoiding "-0". */
export function fmt(n: number): string {
  const r = Math.round(n * 100) / 100;
  return (Object.is(r, -0) ? 0 : r).toString();
}

// ───────────────────────── Day offs ─────────────────────────

export function dayOffAmount(e: DayOff): number {
  return e.half ? 0.5 : toDayNum(e.end) - toDayNum(e.start) + 1;
}

export function remoteLength(e: Remote): number {
  return toDayNum(e.end) - toDayNum(e.start) + 1;
}

/** Every calendar day of an entry with its amount (1, or 0.5 for a half day). */
function expandDayOff(e: DayOff): { day: number; amount: number }[] {
  const start = toDayNum(e.start);
  if (e.half) return [{ day: start, amount: 0.5 }];
  const out: { day: number; amount: number }[] = [];
  for (let d = start, end = toDayNum(e.end); d <= end; d++) out.push({ day: d, amount: 1 });
  return out;
}

function yearStart(year: number): number {
  return toDayNum(`${year}-01-01`);
}

function yearEnd(year: number): number {
  return toDayNum(`${year}-12-31`);
}

/** Days of `type` taken between two day numbers (inclusive). */
export function takenBetween(dayOffs: DayOff[], type: DayOffType, from: number, to: number): number {
  let total = 0;
  for (const e of dayOffs) {
    if (e.type !== type) continue;
    for (const { day, amount } of expandDayOff(e)) {
      if (day >= from && day <= to) total += amount;
    }
  }
  return total;
}

/**
 * Regular days carried into `year`. The first tracked year starts with the
 * configured carryover. After that: whatever regular balance is left on
 * 31 Dec, capped at +5. A negative year-end balance (a deficit) is carried
 * forward as is, so it reduces next year's balance.
 */
export function carryoverInto(year: number, dayOffs: DayOff[], rules: Rules = DEFAULT_RULES): number {
  let carry: number = rules.firstYearCarryover;
  for (let y = rules.firstYear; y < year; y++) {
    const left = carry + rules.regularPerYear - takenBetween(dayOffs, 'regular', yearStart(y), yearEnd(y));
    carry = Math.min(rules.maxCarryover, left);
  }
  return carry;
}

/** Regular days accrued so far this year: 25/12 on the 1st of each month up to `date`. */
export function accruedRegular(date: ISODate, rules: Rules = DEFAULT_RULES): number {
  return (monthOf(date) * rules.regularPerYear) / 12;
}

export interface DayOffBalance {
  date: ISODate;
  year: number;
  /** False for dates before tracking starts. All numbers are 0 then. */
  tracked: boolean;
  carryover: number;
  accrued: number;
  /** Taken from 1 Jan up to and including `date`. */
  regularTaken: number;
  floatingTaken: number;
  sickTaken: number;
  /** carryover + accrued so far − regular taken so far. Must stay ≥ −10. */
  regularNow: number;
  /** carryover + full 25 − regular taken so far. */
  regularYearLeft: number;
  floatingLeft: number;
  sickLeft: number;
  /** regularYearLeft + floatingLeft (sick days are separate). */
  totalYearLeft: number;
  regularBelowLimit: boolean;
  floatingOver: boolean;
  sickOver: boolean;
}

/** Day-off balances as of `date`, counting only days taken on or before it. */
export function dayOffBalanceOn(date: ISODate, dayOffs: DayOff[], rules: Rules = DEFAULT_RULES): DayOffBalance {
  const year = yearOf(date);
  if (year < rules.firstYear) {
    return {
      date, year, tracked: false, carryover: 0, accrued: 0,
      regularTaken: 0, floatingTaken: 0, sickTaken: 0,
      regularNow: 0, regularYearLeft: 0, floatingLeft: 0, sickLeft: 0, totalYearLeft: 0,
      regularBelowLimit: false, floatingOver: false, sickOver: false,
    };
  }
  const from = yearStart(year);
  const to = toDayNum(date);
  const carryover = carryoverInto(year, dayOffs, rules);
  const accrued = accruedRegular(date, rules);
  const regularTaken = takenBetween(dayOffs, 'regular', from, to);
  const floatingTaken = takenBetween(dayOffs, 'floating', from, to);
  const sickTaken = takenBetween(dayOffs, 'sick', from, to);
  const regularNow = carryover + accrued - regularTaken;
  const regularYearLeft = carryover + rules.regularPerYear - regularTaken;
  const floatingLeft = rules.floatingPerYear - floatingTaken;
  const sickLeft = rules.sickPerYear - sickTaken;
  return {
    date, year, tracked: true, carryover, accrued,
    regularTaken, floatingTaken, sickTaken,
    regularNow, regularYearLeft, floatingLeft, sickLeft,
    totalYearLeft: regularYearLeft + floatingLeft,
    regularBelowLimit: regularNow < -rules.maxDeficit - EPS,
    floatingOver: floatingLeft < -EPS,
    sickOver: sickLeft < -EPS,
  };
}

/** Problems caused by this entry, given everything taken before it. */
export function dayOffIssues(entry: DayOff, dayOffs: DayOff[], rules: Rules = DEFAULT_RULES): string[] {
  const days = expandDayOff(entry).filter(({ day }) => day >= yearStart(rules.firstYear));
  if (days.length === 0) return []; // before tracking starts: not counted, nothing to warn about

  const issues: string[] = [];
  if (entry.type === 'regular') {
    let worst: DayOffBalance | null = null;
    for (const { day } of days) {
      const b = dayOffBalanceOn(fromDayNum(day), dayOffs, rules);
      if (b.regularBelowLimit && (!worst || b.regularNow < worst.regularNow)) worst = b;
    }
    if (worst) {
      issues.push(`Regular balance drops to ${fmt(worst.regularNow)} on ${formatDate(worst.date, false)} (limit -${fmt(rules.maxDeficit)})`);
    }
  } else {
    const flaggedYears = new Set<number>();
    for (const { day } of days) {
      const b = dayOffBalanceOn(fromDayNum(day), dayOffs, rules);
      if (flaggedYears.has(b.year)) continue;
      if (entry.type === 'floating' && b.floatingOver) {
        issues.push(`More than ${rules.floatingPerYear} floating day${rules.floatingPerYear === 1 ? "" : "s"} in ${b.year}`);
        flaggedYears.add(b.year);
      }
      if (entry.type === 'sick' && b.sickOver) {
        issues.push(`More than ${rules.sickPerYear} sick days in ${b.year}`);
        flaggedYears.add(b.year);
      }
    }
  }
  return issues;
}

// ───────────────────────── Remote days ─────────────────────────

/** Sorted unique remote day numbers (overlapping entries count once). */
function remoteDayNums(remotes: Remote[]): number[] {
  const set = new Set<number>();
  for (const r of remotes) {
    for (let d = toDayNum(r.start), end = toDayNum(r.end); d <= end; d++) set.add(d);
  }
  return [...set].sort((a, b) => a - b);
}

export interface RemoteStatus {
  date: ISODate;
  /** First day of the 365-day window that ends on `date`. */
  windowStart: ISODate;
  /** Remote days in the window, including `date` itself. */
  used: number;
  /** remoteLimit − used. Negative means over the limit. */
  available: number;
  /** When the oldest counted day leaves the window, or null if none used. */
  nextFreeDate: ISODate | null;
}

/** Remote days used/available in the rolling window ending on `date`. Later days are ignored. */
export function remoteStatusOn(date: ISODate, remotes: Remote[], rules: Rules = DEFAULT_RULES): RemoteStatus {
  const end = toDayNum(date);
  const start = end - rules.remoteWindowDays + 1;
  const inWindow = remoteDayNums(remotes).filter((d) => d >= start && d <= end);
  return {
    date,
    windowStart: fromDayNum(start),
    used: inWindow.length,
    available: rules.remoteLimit - inWindow.length,
    nextFreeDate: inWindow.length ? fromDayNum(inWindow[0] + rules.remoteWindowDays) : null,
  };
}

/**
 * Remote days on which the window ending that day has more than the limit.
 * Any over-full window is caught by checking windows that end on a remote day.
 * Returns a map day number → count in that window.
 */
export function remoteViolations(remotes: Remote[], rules: Rules = DEFAULT_RULES): Map<number, number> {
  const days = remoteDayNums(remotes);
  const out = new Map<number, number>();
  let lo = 0;
  for (let hi = 0; hi < days.length; hi++) {
    while (days[lo] < days[hi] - rules.remoteWindowDays + 1) lo++;
    const count = hi - lo + 1;
    if (count > rules.remoteLimit) out.set(days[hi], count);
  }
  return out;
}

export function remoteIssues(entry: Remote, violations: Map<number, number>, rules: Rules = DEFAULT_RULES): string[] {
  for (let d = toDayNum(entry.start), end = toDayNum(entry.end); d <= end; d++) {
    const count = violations.get(d);
    if (count !== undefined) {
      return [`${count} remote days in the ${rules.remoteWindowDays} days ending ${formatDate(fromDayNum(d), false)} (limit ${rules.remoteLimit})`];
    }
  }
  return [];
}

// ───────────────────────── All warnings ─────────────────────────

export interface EntryIssues {
  dayOffs: Map<string, string[]>;
  remotes: Map<string, string[]>;
}

export function allIssues(data: AppData): EntryIssues {
  const dayOffs = new Map<string, string[]>();
  for (const e of data.dayOffs) {
    const issues = dayOffIssues(e, data.dayOffs, data.settings);
    if (issues.length) dayOffs.set(e.id, issues);
  }
  const violations = remoteViolations(data.remotes, data.settings);
  const remotes = new Map<string, string[]>();
  for (const r of data.remotes) {
    const issues = remoteIssues(r, violations, data.settings);
    if (issues.length) remotes.set(r.id, issues);
  }
  return { dayOffs, remotes };
}

/** True if the two entries share a day, except two half days on the same date. */
export function dayOffsOverlap(a: DayOff, b: DayOff): boolean {
  if (a.half && b.half) return false;
  return toDayNum(a.start) <= toDayNum(b.end) && toDayNum(b.start) <= toDayNum(a.end);
}

export function remotesOverlap(a: Remote, b: Remote): boolean {
  return toDayNum(a.start) <= toDayNum(b.end) && toDayNum(b.start) <= toDayNum(a.end);
}
