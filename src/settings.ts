import { DEFAULT_RULES, type Rules } from './logic';

type KeysOf<T> = { [K in keyof Rules]: Rules[K] extends T ? K : never }[keyof Rules];
export type NumberKey = KeysOf<number>;
export type SwitchKey = KeysOf<boolean>;

interface Base {
  label: string;
  help: string;
  group: 'dayoffs' | 'remote';
  /** Only shown (and used) while all of these switches are on. */
  requires?: SwitchKey[];
}

export interface NumberField extends Base {
  kind: 'number';
  key: NumberKey;
  min: number;
  max: number;
  /** Whole numbers only. */
  integer: boolean;
}

export interface SwitchField extends Base {
  kind: 'switch';
  key: SwitchKey;
  /** Help text while the switch is off. */
  offHelp: string;
}

export type RuleField = NumberField | SwitchField;

/** In display order. */
export const RULE_FIELDS: RuleField[] = [
  { kind: 'number', key: 'regularPerYear', label: 'Regular days / year', help: 'Your yearly allowance', min: 0, max: 366, integer: false, group: 'dayoffs' },
  { kind: 'switch', key: 'useAccrual', label: 'Monthly accrual', help: '1/12 of the yearly days added on the 1st of each month', offHelp: 'All regular days available from 1 Jan', group: 'dayoffs' },
  { kind: 'switch', key: 'useDeficitLimit', label: 'Negative balance limit', help: 'Warn when the balance goes too low', offHelp: 'No limit on going negative', group: 'dayoffs' },
  { kind: 'number', key: 'maxDeficit', label: 'Allowed negative balance', help: 'Balance may go down to minus this', min: 0, max: 366, integer: false, group: 'dayoffs', requires: ['useDeficitLimit'] },
  { kind: 'switch', key: 'useCarryover', label: 'Carryover', help: 'Unused regular days move to next year', offHelp: 'Unused days are lost on 31 Dec', group: 'dayoffs' },
  { kind: 'number', key: 'maxCarryover', label: 'Max carryover', help: 'Most days that can move to next year', min: 0, max: 366, integer: false, group: 'dayoffs', requires: ['useCarryover'] },
  { kind: 'switch', key: 'useFloating', label: 'Floating days', help: 'Extra days usable any time in the year', offHelp: 'No floating days', group: 'dayoffs' },
  { kind: 'number', key: 'floatingPerYear', label: 'Floating days / year', help: 'Available from 1 Jan, not carried over', min: 0, max: 366, integer: false, group: 'dayoffs', requires: ['useFloating'] },
  { kind: 'switch', key: 'useSickLimit', label: 'Sick day limit', help: 'Sick days are capped each year', offHelp: 'Sick days are logged, no cap', group: 'dayoffs' },
  { kind: 'number', key: 'sickPerYear', label: 'Sick days / year', help: 'Available from 1 Jan, not carried over', min: 0, max: 366, integer: false, group: 'dayoffs', requires: ['useSickLimit'] },
  { kind: 'number', key: 'firstYear', label: 'Start year', help: 'Day offs are counted from 1 Jan of this year', min: 2000, max: 2100, integer: true, group: 'dayoffs' },
  { kind: 'number', key: 'firstYearCarryover', label: 'Carryover into start year', help: 'Regular days you begin the start year with', min: -366, max: 366, integer: false, group: 'dayoffs' },
  { kind: 'switch', key: 'useRemote', label: 'Track remote days', help: 'Shows the Remote tab', offHelp: 'Remote tab hidden', group: 'remote' },
  { kind: 'number', key: 'remoteLimit', label: 'Remote days allowed', help: 'Maximum within the period below', min: 0, max: 3660, integer: true, group: 'remote', requires: ['useRemote'] },
  { kind: 'switch', key: 'remoteRolling', label: 'Rolling window', help: 'Limit applies to any rolling period', offHelp: 'Limit per calendar year, resets 1 Jan', group: 'remote', requires: ['useRemote'] },
  { kind: 'number', key: 'remoteWindowDays', label: 'Window length (days)', help: '365 = the date and the 364 days before it', min: 1, max: 3660, integer: true, group: 'remote', requires: ['useRemote', 'remoteRolling'] },
];

export const NUMBER_FIELDS = RULE_FIELDS.filter((f): f is NumberField => f.kind === 'number');
export const SWITCH_FIELDS = RULE_FIELDS.filter((f): f is SwitchField => f.kind === 'switch');

/** Whether a field is shown given the current switch values. */
export function isActive(field: RuleField, switches: Pick<Rules, SwitchKey>): boolean {
  return (field.requires ?? []).every((k) => switches[k]);
}

/** Returns an error message for a value, or null if it is fine. */
export function checkRule(field: NumberField, value: number): string | null {
  if (!Number.isFinite(value)) return 'Enter a number';
  if (field.integer && !Number.isInteger(value)) return 'Whole number only';
  if (value < field.min || value > field.max) return `Between ${field.min} and ${field.max}`;
  return null;
}

/** Settings from storage or a backup; anything missing or invalid falls back to the default. */
export function normalizeRules(raw: unknown): Rules {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: Rules = { ...DEFAULT_RULES };
  for (const f of NUMBER_FIELDS) {
    const v = src[f.key];
    if (typeof v === 'number' && checkRule(f, v) === null) out[f.key] = v;
  }
  for (const f of SWITCH_FIELDS) {
    const v = src[f.key];
    if (typeof v === 'boolean') out[f.key] = v;
  }
  return out;
}
