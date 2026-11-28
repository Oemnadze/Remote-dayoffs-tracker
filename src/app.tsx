import { useEffect, useMemo, useState } from 'preact/hooks';
import type { AppData } from './logic';
import { allIssues } from './logic';
import { loadData, requestPersistence, saveData } from './storage';
import { Summary } from './views/Summary';
import { DayOffs } from './views/DayOffs';
import { Remotes } from './views/Remotes';
import { More } from './views/More';

type Tab = 'summary' | 'dayoffs' | 'remote' | 'more';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'summary', label: 'Summary', icon: 'M4 19V11M10 19V5M16 19v-6M22 19H2' },
  { id: 'dayoffs', label: 'Days off', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { id: 'remote', label: 'Remote', icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18' },
  { id: 'more', label: 'Settings', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1' },
];

export function App() {
  const [data, setData] = useState<AppData>(loadData);
  const [tab, setTab] = useState<Tab>('summary');
  const issues = useMemo(() => allIssues(data), [data]);

  useEffect(() => saveData(data), [data]);
  useEffect(requestPersistence, []);

  return (
    <div class="app">
      <main class="content">
        {tab === 'summary' && <Summary data={data} issues={issues} />}
        {tab === 'dayoffs' && <DayOffs data={data} setData={setData} issues={issues.dayOffs} />}
        {tab === 'remote' && <Remotes data={data} setData={setData} issues={issues.remotes} />}
        {tab === 'more' && <More data={data} setData={setData} />}
      </main>
      <nav class="tab-bar">
        {TABS.filter((t) => t.id !== 'remote' || data.settings.useRemote).map((t) => (
          <button
            type="button"
            key={t.id}
            class={tab === t.id ? 'tab active' : 'tab'}
            onClick={() => {
              setTab(t.id);
              window.scrollTo(0, 0);
            }}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path d={t.icon} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
