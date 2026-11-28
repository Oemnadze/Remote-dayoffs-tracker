import { isISODate } from './dates';
import { type AppData, type DayOff, type Remote, DAY_OFF_TYPES, DEFAULT_RULES } from './logic';
import { normalizeRules } from './settings';

const KEY = 'remote-dayoffs-tracker:data';
const BACKUP_KEY = 'remote-dayoffs-tracker:last-backup';

export function emptyData(): AppData {
  return { version: 1, settings: { ...DEFAULT_RULES }, dayOffs: [], remotes: [] };
}

export function newId(): string {
  // crypto.randomUUID is missing on plain-http LAN testing, so don't rely on it.
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function fail(msg: string): never {
  throw new Error(msg);
}

function optionalNote(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

/** Validate unknown JSON (from storage or an imported file) into AppData. Throws if invalid. */
export function parseData(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') fail('Not a backup file');
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.dayOffs) || !Array.isArray(obj.remotes)) fail('Backup is missing dayOffs/remotes');

  const dayOffs: DayOff[] = obj.dayOffs.map((v, i) => {
    const e = v as Record<string, unknown>;
    if (!DAY_OFF_TYPES.includes(e.type as DayOff['type'])) fail(`Day off #${i + 1}: bad type`);
    if (!isISODate(e.start) || !isISODate(e.end) || e.end < e.start) fail(`Day off #${i + 1}: bad dates`);
    const half = e.half === true;
    return {
      id: typeof e.id === 'string' && e.id ? e.id : newId(),
      type: e.type as DayOff['type'],
      start: e.start,
      end: half ? e.start : e.end,
      half,
      note: optionalNote(e.note),
    };
  });

  const remotes: Remote[] = obj.remotes.map((v, i) => {
    const e = v as Record<string, unknown>;
    if (typeof e.country !== 'string' || !e.country.trim()) fail(`Remote #${i + 1}: missing country`);
    if (!isISODate(e.start) || !isISODate(e.end) || e.end < e.start) fail(`Remote #${i + 1}: bad dates`);
    return {
      id: typeof e.id === 'string' && e.id ? e.id : newId(),
      country: e.country.trim(),
      start: e.start,
      end: e.end,
      note: optionalNote(e.note),
    };
  });

  return { version: 1, settings: normalizeRules(obj.settings), dayOffs, remotes };
}

export function loadData(): AppData {
  const raw = localStorage.getItem(KEY);
  if (!raw) return emptyData();
  try {
    return parseData(JSON.parse(raw));
  } catch {
    // Never silently lose data: keep the unreadable copy aside before starting fresh.
    localStorage.setItem(`${KEY}:unreadable-${Date.now()}`, raw);
    return emptyData();
  }
}

export function saveData(data: AppData): void {
  localStorage.setItem(KEY, JSON.stringify(data));
}

export function getLastBackup(): string | null {
  return localStorage.getItem(BACKUP_KEY);
}

export function setLastBackup(iso: string): void {
  localStorage.setItem(BACKUP_KEY, iso);
}

/** Ask the browser not to evict our storage. Best effort. */
export function requestPersistence(): void {
  navigator.storage?.persist?.().catch(() => {});
}
