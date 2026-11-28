import { useState } from 'preact/hooks';
import { todayISO } from '../dates';
import { type AppData, type Rules, DEFAULT_RULES, fmt } from '../logic';
import { RULE_FIELDS, type RuleField, checkRule } from '../settings';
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

// ───────────────────────── Numbers ─────────────────────────

type Draft = Record<keyof Rules, string>;

const toDraft = (r: Rules): Draft =>
  Object.fromEntries(RULE_FIELDS.map((f) => [f.key, String(r[f.key])])) as Draft;

const parseNum = (s: string): number => (s.trim() === '' ? NaN : Number(s.trim().replace(',', '.')));

function RulesEditor(props: {
  rules: Rules;
  message: string;
  onMessage: (m: string) => void;
  onSave: (r: Rules) => void;
}) {
  const { rules, message, onMessage: setMessage, onSave } = props;
  const [draft, setDraft] = useState<Draft>(() => toDraft(rules));

  const errors = Object.fromEntries(
    RULE_FIELDS.map((f) => [f.key, checkRule(f, parseNum(draft[f.key]))]),
  ) as Record<keyof Rules, string | null>;
  const valid = RULE_FIELDS.every((f) => !errors[f.key]);
  const changed = RULE_FIELDS.some((f) => parseNum(draft[f.key]) !== rules[f.key]);
  const isDefault = RULE_FIELDS.every((f) => rules[f.key] === DEFAULT_RULES[f.key]);

  const save = (ev: Event) => {
    ev.preventDefault();
    if (!valid || !changed) return;
    const next = { ...rules };
    for (const f of RULE_FIELDS) next[f.key] = parseNum(draft[f.key]);
    onSave(next);
    setMessage('Saved. All balances now use these numbers.');
  };

  const reset = () => {
    if (!confirm('Put all numbers back to the defaults?')) return;
    onSave({ ...DEFAULT_RULES });
    setMessage('Back to defaults.');
  };

  const fieldRows = (group: RuleField['group']) =>
    RULE_FIELDS.filter((f) => f.group === group).map((f) => (
      <label class="setting-row" key={f.key}>
        <span class="setting-text">
          <span>{f.label}</span>
          <span class={errors[f.key] ? 'setting-help danger' : 'setting-help'}>{errors[f.key] ?? f.help}</span>
        </span>
        <input
          type="text"
          inputMode={f.min < 0 ? 'text' : f.integer ? 'numeric' : 'decimal'}
          value={draft[f.key]}
          onInput={(e) => {
            const value = e.currentTarget.value;
            setDraft((d) => ({ ...d, [f.key]: value }));
            setMessage('');
          }}
        />
      </label>
    ));

  return (
    <form onSubmit={save}>
      <h3 class="section-title">Day offs</h3>
      <div class="card form-card">{fieldRows('dayoffs')}</div>
      <h3 class="section-title">Remote days</h3>
      <div class="card form-card">{fieldRows('remote')}</div>
      <p class="hint">Changes apply to every year, past ones included.</p>
      <button type="submit" class="primary-btn" disabled={!valid || !changed}>Save numbers</button>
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

function HowItCounts({ rules }: { rules: Rules }) {
  return (
    <>
      <h3 class="section-title">How it counts</h3>
      <div class="card">
        <ul class="rules">
          <li>Day offs are counted from 1 Jan {rules.firstYear}, starting with {fmt(rules.firstYearCarryover)} carried-over day(s).</li>
          <li>
            Regular: {fmt(rules.regularPerYear)} a year, {fmt(rules.regularPerYear / 12)} added on the 1st of each month.
            The balance so far must not go below −{fmt(rules.maxDeficit)}.
          </li>
          <li>Up to {fmt(rules.maxCarryover)} unused regular days move to next year. A deficit moves too.</li>
          <li>
            Floating: {fmt(rules.floatingPerYear)} a year. Sick: {fmt(rules.sickPerYear)} a year. Both are available
            from 1 Jan and never carry over.
          </li>
          <li>Remote: at most {rules.remoteLimit} days in any {rules.remoteWindowDays}-day window.</li>
          <li>Every calendar day counts, weekends included. Half days count as 0.5.</li>
        </ul>
      </div>
    </>
  );
}
