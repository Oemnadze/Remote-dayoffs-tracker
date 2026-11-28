import { useMemo, useState } from 'preact/hooks';
import { formatRange, toDayNum, todayISO } from '../dates';
import { type AppData, type Remote, remoteLength, remotesOverlap } from '../logic';
import { newId } from '../storage';
import { AddButton, Field, PageHeader, Sheet, Warnings, groupByYear, plural } from '../ui';

interface Props {
  data: AppData;
  setData: (fn: (d: AppData) => AppData) => void;
  issues: Map<string, string[]>;
}

export function Remotes({ data, setData, issues }: Props) {
  const [editing, setEditing] = useState<Remote | 'new' | null>(null);
  const countries = useMemo(
    () => [...new Set(data.remotes.map((r) => r.country))].sort((a, b) => a.localeCompare(b)),
    [data.remotes],
  );

  const save = (entry: Remote) => {
    setData((d) => ({
      ...d,
      remotes: d.remotes.some((e) => e.id === entry.id)
        ? d.remotes.map((e) => (e.id === entry.id ? entry : e))
        : [...d.remotes, entry],
    }));
    setEditing(null);
  };
  const remove = (id: string) => {
    setData((d) => ({ ...d, remotes: d.remotes.filter((e) => e.id !== id) }));
    setEditing(null);
  };

  return (
    <>
      <PageHeader title="Remote" action={<AddButton label="Add remote days" onClick={() => setEditing('new')} />} />

      {data.remotes.length === 0 && (
        <div class="empty">No remote days yet. Tap + to add a trip.</div>
      )}

      {groupByYear(data.remotes).map(({ year, items }) => (
        <section key={year}>
          <h3 class="section-title">
            {year}
            <span class="section-sub">{plural(daysInYear(data.remotes, year), 'day')}</span>
          </h3>
          <ul class="card list">
            {items.map((e) => (
              <li key={e.id} onClick={() => setEditing(e)}>
                <span class="badge remote">{e.country}</span>
                <div class="list-main">
                  <div>{formatRange(e.start, e.end)}</div>
                  {e.note && <div class="list-note">{e.note}</div>}
                  <Warnings items={issues.get(e.id)} />
                </div>
                <span class="list-amount">{plural(remoteLength(e), 'day')}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {editing && (
        <RemoteForm
          initial={editing === 'new' ? null : editing}
          others={data.remotes.filter((e) => editing === 'new' || e.id !== editing.id)}
          countries={countries}
          onSave={save}
          onDelete={remove}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

/** Unique remote days falling in a calendar year. */
function daysInYear(remotes: Remote[], year: number): number {
  const from = toDayNum(`${year}-01-01`);
  const to = toDayNum(`${year}-12-31`);
  const set = new Set<number>();
  for (const r of remotes) {
    for (let d = Math.max(from, toDayNum(r.start)), e = Math.min(to, toDayNum(r.end)); d <= e; d++) set.add(d);
  }
  return set.size;
}

function RemoteForm(props: {
  initial: Remote | null;
  others: Remote[];
  countries: string[];
  onSave: (e: Remote) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const init = props.initial;
  const [country, setCountry] = useState(init?.country ?? '');
  const [start, setStart] = useState(init?.start ?? todayISO());
  const [end, setEnd] = useState(init?.end ?? todayISO());
  const [note, setNote] = useState(init?.note ?? '');
  const [error, setError] = useState('');

  const changeStart = (v: string) => {
    if (!end || end < v || end === start) setEnd(v);
    setStart(v);
  };

  const submit = (ev: Event) => {
    ev.preventDefault();
    const entry: Remote = {
      id: init?.id ?? newId(),
      country: country.trim(),
      start,
      end,
      note: note.trim() || undefined,
    };
    if (!entry.country) return setError('Enter a country.');
    if (!entry.start || !entry.end) return setError('Pick the dates.');
    if (entry.end < entry.start) return setError('End date is before start date.');
    const clash = props.others.find((o) => remotesOverlap(o, entry));
    if (clash) return setError(`Overlaps existing remote days: ${clash.country}, ${formatRange(clash.start, clash.end)}`);
    props.onSave(entry);
  };

  const days = start && end && end >= start ? toDayNum(end) - toDayNum(start) + 1 : 0;

  return (
    <Sheet title={init ? 'Edit remote days' : 'New remote days'} formId="remote-form" onClose={props.onClose}>
      <form id="remote-form" onSubmit={submit}>
        <div class="card form-card">
          <Field label="Country">
            <input
              type="text"
              list="countries"
              value={country}
              placeholder="e.g. Spain"
              autocapitalize="words"
              onInput={(e) => setCountry(e.currentTarget.value)}
            />
            <datalist id="countries">
              {props.countries.map((c) => <option key={c} value={c} />)}
            </datalist>
          </Field>
          <Field label="From">
            <input type="date" value={start} required onChange={(e) => changeStart(e.currentTarget.value)} />
          </Field>
          <Field label="To">
            <input type="date" value={end} min={start} required onChange={(e) => setEnd(e.currentTarget.value)} />
          </Field>
          <Field label="Note">
            <input type="text" value={note} placeholder="Optional" onInput={(e) => setNote(e.currentTarget.value)} />
          </Field>
        </div>

        <p class="hint">{days > 0 ? `${plural(days, 'day')} (every calendar day counts)` : ''}</p>
        {error && <p class="form-error">{error}</p>}

        {init && (
          <button type="button" class="danger-btn" onClick={() => confirm('Delete these remote days?') && props.onDelete(init.id)}>
            Delete
          </button>
        )}
      </form>
    </Sheet>
  );
}
