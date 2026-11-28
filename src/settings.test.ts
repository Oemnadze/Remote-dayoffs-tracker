import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, type Rules, carryoverInto, dayOffBalanceOn, remoteStatusOn, remoteViolations } from './logic';
import { normalizeRules } from './settings';
import { parseData } from './storage';

const custom = (over: Partial<Rules>): Rules => ({ ...DEFAULT_RULES, ...over });

describe('custom numbers', () => {
  it('uses custom yearly days, floating, sick and start carryover', () => {
    const r = custom({ regularPerYear: 24, floatingPerYear: 2, sickPerYear: 5, firstYearCarryover: 3 });
    const b = dayOffBalanceOn('2027-02-15', [], r);
    expect(b.accrued).toBe(4); // 2 months × 24/12
    expect(b.regularNow).toBe(7);
    expect(b.regularYearLeft).toBe(27);
    expect(b.floatingLeft).toBe(2);
    expect(b.sickLeft).toBe(5);
  });

  it('uses a custom carryover cap and start year', () => {
    expect(carryoverInto(2028, [], custom({ maxCarryover: 3 }))).toBe(3);
    expect(dayOffBalanceOn('2026-06-01', [], custom({ firstYear: 2026 })).tracked).toBe(true);
  });

  it('uses a custom allowed deficit', () => {
    const offs = [{ id: 'a', type: 'regular' as const, start: '2027-01-04', end: '2027-01-12', half: false }]; // 9 days
    expect(dayOffBalanceOn('2027-01-12', offs).regularBelowLimit).toBe(false); // 3.08 - 9 = -5.92 ≥ -10
    expect(dayOffBalanceOn('2027-01-12', offs, custom({ maxDeficit: 5 })).regularBelowLimit).toBe(true);
  });

  it('uses a custom remote limit and window', () => {
    const remotes = [{ id: 'r', country: 'X', start: '2025-12-02', end: '2025-12-02' }];
    // 365-day window ending 2 Dec 2026 starts 3 Dec 2025; a 366-day one includes 2 Dec 2025.
    expect(remoteStatusOn('2026-12-02', remotes).used).toBe(0);
    expect(remoteStatusOn('2026-12-02', remotes, custom({ remoteWindowDays: 366 })).used).toBe(1);
    expect(remoteStatusOn('2026-01-01', remotes, custom({ remoteLimit: 20 })).available).toBe(19);
    expect(remoteViolations(remotes, custom({ remoteLimit: 0 })).size).toBe(1);
  });
});

describe('settings storage', () => {
  it('fills defaults for data saved before settings existed', () => {
    const d = parseData({ version: 1, dayOffs: [], remotes: [] });
    expect(d.settings).toEqual(DEFAULT_RULES);
  });

  it('keeps valid values and drops invalid ones', () => {
    const r = normalizeRules({ regularPerYear: 28, sickPerYear: -3, remoteLimit: 'x', remoteWindowDays: 365.5, maxDeficit: 7.5 });
    expect(r.regularPerYear).toBe(28);
    expect(r.sickPerYear).toBe(DEFAULT_RULES.sickPerYear);
    expect(r.remoteLimit).toBe(DEFAULT_RULES.remoteLimit);
    expect(r.remoteWindowDays).toBe(DEFAULT_RULES.remoteWindowDays);
    expect(r.maxDeficit).toBe(7.5);
  });
});
