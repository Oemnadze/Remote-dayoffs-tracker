import { useState } from 'preact/hooks';
import { todayISO } from '../dates';
import { type AppData, type Rules, DEFAULT_RULES, fmt } from '../logic';
import {
  NUMBER_FIELDS, RULE_FIELDS, SWITCH_FIELDS, type NumberKey, type RuleField, type SwitchKey, checkRule, isActive,
} from '../settings';
import { getLastBackup, parseData, setLastBackup } from '../storage';
import { PageHeader } from '../ui';

interface Props {
  data: AppData;
  setData: (fn: (d: AppData) => AppData) => void;
}

export function More({ data, setData }: Props) {
  const [rulesMessage, setRulesMessage] = useState('');
  return (
    <>
      <PageHeader title="Settings" />
      {/* Re-mount when settings change from outside (e.g. a restored backup) so the form shows them. */}
      <RulesEditor
        key={JSON.stringify(data.settings)}
        rules={data.settings}
        message={rulesMessage}
        onMessage={setRulesMessage}
        onSave={(settings) => setData((d) => ({ ...d, settings }))}
      />
      <Backup data={data} setData={setData} />
      <HowItCounts rules={data.settings} />
      <p class="hint center">
        {data.dayOffs.length} day-off entries · {data.remotes.length} remote entries
      </p>
    </>
  );
}

// ───────────────────────── Numbers & switches ─────────────────────────

type NumberDraft = Record<NumberKey, string>;
type Switches = Pick<Rules, SwitchKey>;

const toNumberDraft = (r: Rules): NumberDraft =>
  Object.fromEntries(NUMBER_FIELDS.map((f) => [f.key, String(r[f.key])])) as NumberDraft;
const toSwitches = (r: Rules): Switches =>
  Object.fromEntries(SWITCH_FIELDS.map((f) => [f.key, r[f.key]])) as Switches;

const parseNum = (s: string): number => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.')));

function RulesEditor(props: {
  rules: Rules;
  message: string;
  onMessage: (m: string) => void;
  onSave: (r: Rules) => void;
}) {
  const { rules, message, onMessage: setMessage, onSave } = props;
  const [numbers, setNumbers] = useState<NumberDraft>(() => toNumberDraft(rules));
  const [switches, setSwitches] = useState<Switches>(() => toSwitches(rules));

  // Hidden fields keep their saved value, so only shown ones are checked.
  const shown = NUMBER_FIELDS.filter((f) => isActive(f, switches));
  const errors = Object.fromEntries(
    shown.map((f) => [f.key, checkRule(f, parseNum(numbers[f.key]))]),
  ) as Partial<Record<NumberKey, string | null>>;
  const valid = shown.every((f) => !errors[f.key]);

  const next: Rules = { ...rules, ...switches };
  if (valid) for (const f of shown) next[f.key] = parseNum(numbers[f.key]);
  const keys = Object.keys(DEFAULT_RULES) as (keyof Rules)[];
  const changed = keys.some((k) => next[k] !== rules[k]);
  const isDefault = keys.every((k) => rules[k] === DEFAULT_RULES[k]);

  const save = (ev: Event) => {
    ev.preventDefault();
    if (!valid || !changed) return;
    onSave(next);
    setMessage('Saved. All balances now use these settings.');
  };

  const reset = () => {
    if (!confirm('Put all settings back to the defaults?')) return;
    onSave({ ...DEFAULT_RULES });
    setMessage('Back to defaults.');
  };

  const row = (f: RuleField) => {
    if (f.kind === 'switch') {
      const on = switches[f.key];
      return (
        <label class="setting-row" key={f.key}>
          <span class="setting-text">
            <span>{f.label}</span>
            <span class="setting-help">{on ? f.help : f.offHelp}</span>
          </span>
          <input
            type="checkbox"
            class="switch"
            checked={on}
            onChange={(e) => {
              const value = e.currentTarget.checked;
              setSwitches((s) => ({ ...s, [f.key]: value }));
              setMessage('');
            }}
          />
        </label>
      );
    }
    const error = errors[f.key];
    return (
      <label class="setting-row" key={f.key}>
        <span class="setting-text">
          <span>{f.label}</span>
          <span class={error ? 'setting-help danger' : 'setting-help'}>{error ?? f.help}</span>
        </span>
        <input
          type="text"
          inputMode={f.min < 0 ? 'text' : f.integer ? 'numeric' : 'decimal'}
          value={numbers[f.key]}
          onInput={(e) => {
            const value = e.currentTarget.value;
            setNumbers((d) => ({ ...d, [f.key]: value }));
            setMessage('');
          }}
        />
      </label>
    );
  };

  const rows = (group: RuleField['group']) =>
    RULE_FIELDS.filter((f) => f.group === group && isActive(f, switches)).map(row);

  return (
    <form onSubmit={save}>
      <h3 class="section-title">Day offs</h3>
      <div class="card form-card">{rows('dayoffs')}</div>
      <h3 class="section-title">Remote days</h3>
      <div class="card form-card">{rows('remote')}</div>
      <p class="hint">Changes apply to every year, past ones included.</p>
      <button type="submit" class="primary-btn" disabled={!valid || !changed}>Save settings</button>
      {!isDefault && <button type="button" class="secondary-btn" onClick={reset}>Reset to defaults</button>}
      {message && <p class="hint">{message}</p>}
    </form>
  );
}

// ───────────────────────── Backup ─────────────────────────

function Backup({ data, setData }: Props) {
  const [lastBackup, setLast] = useState(getLastBackup());
  const [message, setMessage] = useState('');

  const exportData = async () => {
    const name = `dayoffs-backup-${todayISO()}.json`;
    const file = new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        // iPhone: opens the share sheet → "Save to Files" (iCloud Drive).
        await navigator.share({ files: [file] });
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      const now = new Date().toISOString();
      setLastBackup(now);
      setLast(now);
      setMessage('Backup exported.');
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setMessage(`Export failed: ${(err as Error).message}`);
    }
  };

  const importData = async (ev: Event) => {
    const input = ev.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const parsed = parseData(JSON.parse(await file.text()));
      const ok = confirm(
        `Replace everything in the app with this backup?\n\n` +
          `Backup: ${parsed.dayOffs.length} day offs, ${parsed.remotes.length} remote entries.\n` +
          `Now: ${data.dayOffs.length} day offs, ${data.remotes.length} remote entries.`,
      );
      if (!ok) return;
      setData(() => parsed);
      setMessage('Backup restored.');
    } catch (err) {
      setMessage(`Import failed: ${(err as Error).message}`);
    }
  };

  return (
    <>
      <h3 class="section-title">Backup</h3>
      <div class="card">
        <p class="detail">
          Your data lives only on this phone. If you delete the app icon, the data goes with it, so export a
          backup after changes and save it to iCloud Drive. Backups include these settings.
        </p>
        <p class="detail">
          Last backup: {lastBackup ? new Date(lastBackup).toLocaleString('en-GB') : 'never'}
        </p>
        <button type="button" class="primary-btn" onClick={exportData}>Export backup</button>
        <label class="secondary-btn">
          Import backup…
          <input type="file" accept="application/json,.json" hidden onChange={importData} />
        </label>
        {message && <p class="hint">{message}</p>}
      </div>
    </>
  );
}

// ───────────────────────── Rules text ─────────────────────────

function HowItCounts({ rules: r }: { rules: Rules }) {
  return (
    <>
      <h3 class="section-title">How it counts</h3>
      <div class="card">
        <ul class="rules">
          <li>Day offs are counted from 1 Jan {r.firstYear}, starting with {fmt(r.firstYearCarryover)} carried-over day(s).</li>
          <li>
            Regular: {fmt(r.regularPerYear)} a year,{' '}
            {r.useAccrual ? `${fmt(r.regularPerYear / 12)} added on the 1st of each month.` : 'all available from 1 Jan.'}
            {r.useDeficitLimit && ` The balance so far must not go below −${fmt(r.maxDeficit)}.`}
          </li>
          <li>
            {r.useCarryover
              ? `Up to ${fmt(r.maxCarryover)} unused regular days move to next year. A deficit moves too.`
              : 'Unused regular days are lost on 31 Dec. A deficit still moves to next year.'}
          </li>
          {r.useFloating && <li>Floating: {fmt(r.floatingPerYear)} a year, available from 1 Jan, never carried over.</li>}
          <li>
            {r.useSickLimit
              ? `Sick: ${fmt(r.sickPerYear)} a year, available from 1 Jan, never carried over.`
              : 'Sick days are logged with no yearly cap.'}
          </li>
          {r.useRemote && (
            <li>
              Remote: at most {r.remoteLimit} days{' '}
              {r.remoteRolling ? `in any ${r.remoteWindowDays}-day window.` : 'per calendar year (resets on 1 Jan).'}
            </li>
          )}
          <li>Every calendar day counts, weekends included. Half days count as 0.5.</li>
        </ul>
      </div>
    </>
  );
}
