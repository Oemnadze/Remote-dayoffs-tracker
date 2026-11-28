import { DEFAULT_RULES, type Rules } from './logic';

export interface RuleField {
  key: keyof Rules;
  label: string;
  help: string;
  min: number;
  max: number;
  /** Whole numbers only. */
  integer: boolean;
  group: 'dayoffs' | 'remote';
}

export const RULE_FIELDS: RuleField[] = [
  { key: 'regularPerYear', label: 'Regular days / year', help: 'Added in 12 equal parts on the 1st of each month', min: 0, max: 366, integer: false, group: 'dayoffs' },
  { key: 'floatingPerYear', label: 'Floating days / year', help: 'Available from 1 Jan, not carried over', min: 0, max: 366, integer: false, group: 'dayoffs' },
  { key: 'sickPerYear', label: 'Sick days / year', help: 'Available from 1 Jan, not carried over', min: 0, max: 366, integer: false, group: 'dayoffs' },
  { key: 'maxCarryover', label: 'Max carryover', help: 'Unused regular days moved to next year', min: 0, max: 366, integer: false, group: 'dayoffs' },
  { key: 'maxDeficit', label: 'Allowed negative balance', help: 'Regular balance may go down to minus this', min: 0, max: 366, integer: false, group: 'dayoffs' },
  { key: 'firstYear', label: 'Start year', help: 'Day offs are counted from 1 Jan of this year', min: 2000, max: 2100, integer: true, group: 'dayoffs' },
  { key: 'firstYearCarryover', label: 'Carryover into start year', help: 'Regular days you begin the start year with', min: -366, max: 366, integer: false, group: 'dayoffs' },
  { key: 'remoteLimit', label: 'Remote days allowed', help: 'Maximum within any rolling window', min: 0, max: 3660, integer: true, group: 'remote' },
  { key: 'remoteWindowDays', label: 'Window length (days)', help: '365 = the date and the 364 days before it', min: 1, max: 3660, integer: true, group: 'remote' },
];

/** Returns an error message for a value, or null if it is fine. */
export function checkRule(field: RuleField, value: number): string | null {
  if (!Number.isFinite(value)) return 'Enter a number';
  if (field.integer && !Number.isInteger(value)) return 'Whole number only';
  if (value < field.min || value > field.max) return `Between ${field.min} and ${field.max}`;
  return null;
}

/** Settings from storage or a backup; anything missing or invalid falls back to the default. */
export function normalizeRules(raw: unknown): Rules {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: Rules = { ...DEFAULT_RULES };
  for (const field of RULE_FIELDS) {
    const v = src[field.key];
    if (typeof v === 'number' && checkRule(field, v) === null) out[field.key] = v;
  }
  return out;
}
