import { useState } from 'preact/hooks';
import { todayISO } from '../dates';
import { type AppData, RULES } from '../logic';
import { getLastBackup, parseData, setLastBackup } from '../storage';
import { PageHeader } from '../ui';

interface Props {
  data: AppData;
  setData: (fn: (d: AppData) => AppData) => void;
}

export function More({ data, setData }: Props) {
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
      <PageHeader title="Backup" />

      <div class="card">
        <p class="detail">
          Your data lives only on this phone. If you delete the app icon, the data goes with it, so export a
          backup now and then and keep it in iCloud Drive.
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

      <h3 class="section-title">Rules used</h3>
      <div class="card">
        <ul class="rules">
          <li>Day offs are counted from 1 Jan {RULES.firstYear}, starting with {RULES.firstYearCarryover} carried-over day.</li>
          <li>Regular: {RULES.regularPerYear} a year, {RULES.regularPerYear}/12 ≈ 2.08 added on the 1st of each month. The balance so far must not go below {RULES.regularMinBalance}.</li>
          <li>Up to {RULES.maxCarryover} unused regular days move to next year. A deficit moves too.</li>
          <li>Floating: {RULES.floatingPerYear} a year. Sick: {RULES.sickPerYear} a year. Both are available from 1 Jan and never carry over.</li>
          <li>Remote: at most {RULES.remoteLimit} days in any {RULES.remoteWindowDays}-day window.</li>
          <li>Every calendar day counts, weekends included. Half days count as 0.5.</li>
        </ul>
      </div>

      <p class="hint center">
        {data.dayOffs.length} day-off entries · {data.remotes.length} remote entries
      </p>
    </>
  );
}
