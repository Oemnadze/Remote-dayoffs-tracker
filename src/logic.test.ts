import { describe, expect, it } from 'vitest';
import {
  type DayOff, type DayOffType, type Remote,
  accruedRegular, carryoverInto, dayOffBalanceOn, dayOffIssues, dayOffsOverlap,
  remoteIssues, remoteStatusOn, remoteViolations,
} from './logic';

let n = 0;
const off = (type: DayOffType, start: string, end = start, half = false): DayOff =>
  ({ id: `d${n++}`, type, start, end, half });
const remote = (start: string, end = start, country = 'Spain'): Remote =>
  ({ id: `r${n++}`, country, start, end });

describe('regular accrual', () => {
  it('adds 25/12 on the 1st of each month', () => {
    expect(accruedRegular('2027-01-01')).toBeCloseTo(25 / 12);
    expect(accruedRegular('2027-01-31')).toBeCloseTo(25 / 12);
    expect(accruedRegular('2027-02-01')).toBeCloseTo(50 / 12);
    expect(accruedRegular('2027-12-31')).toBeCloseTo(25);
  });
});

describe('day-off balance', () => {
  it('starts 2027 with 1 carryover, 25 regular, 1 floating, 10 sick', () => {
    const b = dayOffBalanceOn('2027-01-01', []);
    expect(b.tracked).toBe(true);
    expect(b.carryover).toBe(1);
    expect(b.regularNow).toBeCloseTo(1 + 25 / 12);
    expect(b.regularYearLeft).toBe(26);
    expect(b.floatingLeft).toBe(1);
    expect(b.sickLeft).toBe(10);
    expect(b.totalYearLeft).toBe(27);
  });

  it('is not tracked before 2027', () => {
    expect(dayOffBalanceOn('2026-12-31', []).tracked).toBe(false);
  });

  it('ignores day offs taken before 2027', () => {
    const b = dayOffBalanceOn('2027-06-01', [off('regular', '2026-12-01', '2026-12-31')]);
    expect(b.regularTaken).toBe(0);
    expect(b.carryover).toBe(1);
  });

  it('counts only days on or before the date, weekends included', () => {
    const offs = [off('regular', '2027-03-05', '2027-03-08')]; // Fri–Mon
    expect(dayOffBalanceOn('2027-03-04', offs).regularTaken).toBe(0);
    expect(dayOffBalanceOn('2027-03-06', offs).regularTaken).toBe(2);
    expect(dayOffBalanceOn('2027-03-31', offs).regularTaken).toBe(4);
    expect(dayOffBalanceOn('2027-03-31', offs).regularNow).toBeCloseTo(1 + 75 / 12 - 4);
  });

  it('counts half days as 0.5', () => {
    const offs = [off('regular', '2027-02-01', '2027-02-01', true), off('sick', '2027-02-02', '2027-02-02', true)];
    const b = dayOffBalanceOn('2027-02-28', offs);
    expect(b.regularTaken).toBe(0.5);
    expect(b.sickLeft).toBe(9.5);
  });

  it('keeps types separate', () => {
    const offs = [off('floating', '2027-05-03'), off('sick', '2027-05-04', '2027-05-05')];
    const b = dayOffBalanceOn('2027-06-01', offs);
    expect(b.regularTaken).toBe(0);
    expect(b.floatingLeft).toBe(0);
    expect(b.sickLeft).toBe(8);
    expect(b.totalYearLeft).toBe(26);
  });

  it('warns only below -10', () => {
    // Jan: 1 carryover + 2.083 accrued. Taking 13 gives -9.92 (ok), 14 gives -10.92 (warn).
    const offs = [off('regular', '2027-01-04', '2027-01-17')];
    expect(dayOffBalanceOn('2027-01-16', offs).regularBelowLimit).toBe(false);
    expect(dayOffBalanceOn('2027-01-17', offs).regularBelowLimit).toBe(true);
    // Recovers once February accrual arrives.
    expect(dayOffBalanceOn('2027-02-01', offs).regularBelowLimit).toBe(false);
  });

  it('flags floating and sick over the yearly limit', () => {
    const offs = [off('floating', '2027-01-04', '2027-01-05'), off('sick', '2027-03-01', '2027-03-11')];
    const b = dayOffBalanceOn('2027-12-31', offs);
    expect(b.floatingOver).toBe(true);
    expect(b.sickOver).toBe(true);
  });

  it('splits a range across years', () => {
    const offs = [off('regular', '2027-12-30', '2028-01-02')];
    expect(dayOffBalanceOn('2027-12-31', offs).regularTaken).toBe(2);
    expect(dayOffBalanceOn('2028-01-31', offs).regularTaken).toBe(2);
  });
});

describe('carryover', () => {
  it('carries at most 5 unused regular days', () => {
    expect(carryoverInto(2027, [])).toBe(1);
    expect(carryoverInto(2028, [])).toBe(5);
  });

  it('carries what is left when under 5', () => {
    const offs = [off('regular', '2027-06-01', '2027-06-22')]; // 22 days: 1 + 25 - 22 = 4
    expect(carryoverInto(2028, offs)).toBe(4);
    expect(dayOffBalanceOn('2028-01-01', offs).regularYearLeft).toBe(29);
  });

  it('does not carry floating or sick days', () => {
    const offs = [off('sick', '2027-06-01', '2027-06-10')];
    expect(carryoverInto(2028, offs)).toBe(5);
  });

  it('carries a deficit forward', () => {
    const offs = [off('regular', '2027-01-01', '2027-01-28')]; // 28 days: 1 + 25 - 28 = -2
    expect(carryoverInto(2028, offs)).toBe(-2);
  });

  it('chains year to year', () => {
    const offs = [off('regular', '2028-03-01', '2028-03-29')]; // 2028: 5 + 25 - 29 = 1
    expect(carryoverInto(2029, offs)).toBe(1);
  });
});

describe('day-off issues', () => {
  it('flags the entry that breaks the -10 limit', () => {
    const ok = off('regular', '2027-01-04', '2027-01-10');
    const bad = off('regular', '2027-01-11', '2027-01-20');
    const offs = [ok, bad];
    expect(dayOffIssues(ok, offs)).toEqual([]);
    expect(dayOffIssues(bad, offs)[0]).toMatch(/Regular balance drops to -13.92 on 20 Jan 2027/);
  });

  it('does not warn about pre-2027 entries', () => {
    const e = off('regular', '2026-05-01');
    expect(dayOffIssues(e, [e])).toEqual([]);
  });

  it('flags the second floating day only', () => {
    const a = off('floating', '2027-02-01');
    const b = off('floating', '2027-09-01');
    expect(dayOffIssues(a, [a, b])).toEqual([]);
    expect(dayOffIssues(b, [a, b])).toHaveLength(1);
  });

  it('lets two half days share a date', () => {
    expect(dayOffsOverlap(off('regular', '2027-02-01', '2027-02-01', true), off('sick', '2027-02-01', '2027-02-01', true))).toBe(false);
    expect(dayOffsOverlap(off('regular', '2027-02-01'), off('sick', '2027-01-30', '2027-02-02'))).toBe(true);
  });
});

describe('remote days', () => {
  const dec2025 = [remote('2025-12-01', '2025-12-30')]; // 30 days

  it('counts the 365-day window ending on the date', () => {
    expect(remoteStatusOn('2025-12-30', dec2025)).toMatchObject({ used: 30, available: 0 });
    expect(remoteStatusOn('2025-12-15', dec2025)).toMatchObject({ used: 15, available: 15 });
    expect(remoteStatusOn('2026-11-30', dec2025)).toMatchObject({ used: 30, windowStart: '2025-12-01' });
    expect(remoteStatusOn('2026-12-01', dec2025)).toMatchObject({ used: 29, available: 1 });
    expect(remoteStatusOn('2026-12-30', dec2025)).toMatchObject({ used: 0, available: 30 });
  });

  it('reports when the oldest day frees up', () => {
    expect(remoteStatusOn('2026-06-01', dec2025).nextFreeDate).toBe('2026-12-01');
    expect(remoteStatusOn('2025-11-01', dec2025).nextFreeDate).toBe(null);
  });

  it('ignores future remote days', () => {
    expect(remoteStatusOn('2025-11-30', dec2025).used).toBe(0);
  });

  it('counts overlapping entries once', () => {
    const rs = [remote('2026-03-01', '2026-03-10'), remote('2026-03-05', '2026-03-12', 'Italy')];
    expect(remoteStatusOn('2026-03-31', rs).used).toBe(12);
  });

  it('flags the day that pushes a window over 30', () => {
    const extra = remote('2026-06-01', '2026-06-02');
    const rs = [...dec2025, extra];
    const v = remoteViolations(rs);
    expect(v.size).toBe(2);
    expect(remoteIssues(extra, v)[0]).toMatch(/^31 remote days/);
    expect(remoteIssues(rs[0], v)).toEqual([]);
  });

  it('is fine once old days leave the window', () => {
    const rs = [...dec2025, remote('2026-12-01')];
    expect(remoteViolations(rs).size).toBe(0);
  });
});
