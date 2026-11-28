import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES, type DayOff, type Remote, type Rules,
  allIssues, carryoverInto, dayOffBalanceOn, dayOffIssues, remoteIssues, remoteStatusOn, remoteViolations,
} from './logic';
import { RULE_FIELDS, isActive, normalizeRules } from './settings';

const rules = (over: Partial<Rules>): Rules => ({ ...DEFAULT_RULES, ...over });
const off = (type: DayOff['type'], start: string, end = start): DayOff => ({ id: `${type}${start}`, type, start, end, half: false });
const remote = (start: string, end = start): Remote => ({ id: `r${start}`, country: 'Georgia', start, end });

// The user's real remote entries.
const myRemotes = [
  ['2025-12-01', '2025-12-05'], ['2025-12-24'], ['2025-12-29'], ['2026-01-02'], ['2026-01-12', '2026-01-16'],
  ['2026-05-26', '2026-05-29'], ['2026-06-01', '2026-06-02'], ['2026-08-05', '2026-08-07'], ['2026-08-10', '2026-08-11'],
  ['2026-09-01', '2026-09-02'], ['2026-11-20'], ['2026-11-26'], ['2026-12-22', '2026-12-24'],
].map(([s, e]) => remote(s, e ?? s));

describe('monthly accrual switch', () => {
  it('off: all regular days available from 1 Jan', () => {
    const b = dayOffBalanceOn('2027-01-15', [], rules({ useAccrual: false }));
    expect(b.accrued).toBe(25);
    expect(b.regularNow).toBe(26);
  });
});

describe('carryover switch', () => {
  it('off: unused days are lost', () => {
    expect(carryoverInto(2028, [], rules({ useCarryover: false }))).toBe(0);
  });
  it('off: a deficit still moves', () => {
    const offs = [off('regular', '2027-01-01', '2027-01-28')]; // 1 + 25 - 28 = -2
    expect(carryoverInto(2028, offs, rules({ useCarryover: false }))).toBe(-2);
  });
});

describe('negative balance limit switch', () => {
  it('off: no warning however low', () => {
    const offs = [off('regular', '2027-01-04', '2027-01-25')];
    expect(dayOffBalanceOn('2027-01-25', offs).regularBelowLimit).toBe(true);
    const r = rules({ useDeficitLimit: false });
    expect(dayOffBalanceOn('2027-01-25', offs, r).regularBelowLimit).toBe(false);
    expect(dayOffIssues(offs[0], offs, r)).toEqual([]);
  });
});

describe('floating switch', () => {
  it('off: no floating balance, total is regular only, no warnings', () => {
    const offs = [off('floating', '2027-02-01', '2027-02-03')];
    const r = rules({ useFloating: false });
    const b = dayOffBalanceOn('2027-03-01', offs, r);
    expect(b.floatingLeft).toBe(0);
    expect(b.floatingOver).toBe(false);
    expect(b.totalYearLeft).toBe(b.regularYearLeft);
    expect(dayOffIssues(offs[0], offs, r)).toEqual([]);
  });
});

describe('sick limit switch', () => {
  it('off: sick days counted but never over', () => {
    const offs = [off('sick', '2027-03-01', '2027-03-20')];
    const b = dayOffBalanceOn('2027-12-31', offs, rules({ useSickLimit: false }));
    expect(b.sickTaken).toBe(20);
    expect(b.sickOver).toBe(false);
  });
});

describe('remote tracking switch', () => {
  it('off: no remote warnings', () => {
    const data = { version: 1 as const, settings: rules({ useRemote: false, remoteLimit: 0 }), dayOffs: [], remotes: myRemotes };
    expect(allIssues(data).remotes.size).toBe(0);
  });
});

describe('calendar-year remote limit', () => {
  const cal = rules({ remoteRolling: false });

  it('counts from 1 Jan and resets next 1 Jan', () => {
    // 2026 up to 2 Dec: 1 + 5 + 4 + 2 + 3 + 2 + 2 + 1 + 1 = 21
    expect(remoteStatusOn('2026-12-02', myRemotes, cal)).toMatchObject({
      windowStart: '2026-01-01', used: 21, available: 9, nextFreeDate: '2027-01-01',
    });
    expect(remoteStatusOn('2026-12-31', myRemotes, cal).used).toBe(24);
    expect(remoteStatusOn('2027-01-01', myRemotes, cal).used).toBe(0);
  });

  it('rolling mode gives the earlier answer for the same data', () => {
    expect(remoteStatusOn('2026-12-02', myRemotes).available).toBe(4);
  });

  it('flags the day a calendar year goes over, ignoring other years', () => {
    const rs = [remote('2026-12-01', '2026-12-31'), remote('2027-01-01', '2027-01-30')]; // 31 in 2026, 30 in 2027
    const v = remoteViolations(rs, cal);
    expect([...v.keys()].length).toBe(1);
    expect(remoteIssues(rs[0], v, cal)[0]).toBe('31 remote days in 2026 by 31 Dec 2026 (limit 30)');
    expect(remoteIssues(rs[1], v, cal)).toEqual([]);
    // The same entries break a rolling window.
    expect(remoteViolations(rs).size).toBeGreaterThan(0);
  });
});

describe('settings fields', () => {
  it('defaults have every switch on', () => {
    expect(Object.entries(DEFAULT_RULES).filter(([, v]) => typeof v === 'boolean').every(([, v]) => v)).toBe(true);
  });
  it('restores switches from a backup and defaults the missing ones', () => {
    const r = normalizeRules({ useFloating: false, remoteRolling: false, useRemote: 'no' });
    expect(r.useFloating).toBe(false);
    expect(r.remoteRolling).toBe(false);
    expect(r.useRemote).toBe(true);
    expect(r.useAccrual).toBe(true);
  });
  it('hides window length when rolling or remote is off', () => {
    const win = RULE_FIELDS.find((f) => f.key === 'remoteWindowDays')!;
    expect(isActive(win, DEFAULT_RULES)).toBe(true);
    expect(isActive(win, rules({ remoteRolling: false }))).toBe(false);
    expect(isActive(win, rules({ useRemote: false }))).toBe(false);
  });
});
