import { useState } from 'preact/hooks';
import { formatRange, toDayNum, todayISO } from '../dates';
import {
  type AppData, type DayOff, type DayOffType, DAY_OFF_TYPES, TYPE_LABEL,
  dayOffAmount, dayOffsOverlap, fmt, takenBetween,
} from '../logic';
import { newId } from '../storage';
import { AddButton, Field, PageHeader, Sheet, Warnings, groupByYear, plural } from '../ui';

interface Props {
  data: AppData;
  setData: (fn: (d: AppData) => AppData) => void;
  issues: Map<string, string[]>;
}

export function DayOffs({ data, setData, issues }: Props) {
  const [editing, setEditing] = useState<DayOff | 'new' | null>(null);

  const save = (entry: DayOff) => {
    setData((d) => ({
      ...d,
      dayOffs: d.dayOffs.some((e) => e.id === entry.id)
        ? d.dayOffs.map((e) => (e.id === entry.id ? entry : e))
        : [...d.dayOffs, entry],
    }));
    setEditing(null);
  };
  const remove = (id: string) => {
    setData((d) => ({ ...d, dayOffs: d.dayOffs.filter((e) => e.id !== id) }));
    setEditing(null);
  };

  return (
    <>
      <PageHeader title="Days off" action={<AddButton label="Add day off" onClick={() => setEditing('new')} />} />

      {data.dayOffs.length === 0 && (
        <div class="empty">No days off yet. Tap + to add one.</div>
      )}

      {groupByYear(data.dayOffs).map(({ year, items }) => (
        <section key={year}>
          <h3 class="section-title">
            {year}
            <span class="section-sub">
              {year < data.settings.firstYear
                ? 'not counted'
                : DAY_OFF_TYPES
                    .map((t) => [t, takenInYear(data.dayOffs, t, year)] as const)
                    .filter(([t, n]) => t !== 'floating' || data.settings.useFloating || n > 0)
                    .map(([t, n]) => `${TYPE_LABEL[t]} ${fmt(n)}`)
                    .join(' · ')}
            </span>
          </h3>
          <ul class="card list">
            {items.map((e) => (
              <li key={e.id} onClick={() => setEditing(e)}>
                <span class={`badge ${e.type}`}>{TYPE_LABEL[e.type]}</span>
                <div class="list-main">
                  <div>{formatRange(e.start, e.end)}</div>
                  {e.note && <div class="list-note">{e.note}</div>}
                  <Warnings items={issues.get(e.id)} />
                </div>
                <span class="list-amount">{plural(dayOffAmount(e), 'day')}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {editing && (
        <DayOffForm
          initial={editing === 'new' ? null : editing}
          others={data.dayOffs.filter((e) => editing === 'new' || e.id !== editing.id)}
          floating={data.settings.useFloating}
          onSave={save}
          onDelete={remove}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function takenInYear(dayOffs: DayOff[], type: DayOffType, year: number): number {
  return takenBetween(dayOffs, type, toDayNum(`${year}-01-01`), toDayNum(`${year}-12-31`));
}

function DayOffForm(props: {
  /** Floating days enabled in settings. */
  floating: boolean;
  initial: DayOff | null;
  others: DayOff[];
  onSave: (e: DayOff) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const init = props.initial;
  const [type, setType] = useState<DayOffType>(init?.type ?? 'regular');
  const [start, setStart] = useState(init?.start ?? todayISO());
  const [end, setEnd] = useState(init?.end ?? init?.start ?? todayISO());
  const [half, setHalf] = useState(init?.half ?? false);
  const [note, setNote] = useState(init?.note ?? '');
  const [error, setError] = useState('');

  const changeStart = (v: string) => {
    // Keep the end date in step when it was the same day or would end up before the start.
    if (!end || end < v || end === start) setEnd(v);
    setStart(v);
  };

  const submit = (ev: Event) => {
    ev.preventDefault();
    const entry: DayOff = {
      id: init?.id ?? newId(),
      type,
      start,
      end: half ? start : end,
      half,
      note: note.trim() || undefined,
    };
    if (!entry.start || !entry.end) return setError('Pick the dates.');
    if (entry.end < entry.start) return setError('End date is before start date.');
    const clash = props.others.find((o) => dayOffsOverlap(o, entry));
    if (clash) return setError(`Overlaps an existing ${TYPE_LABEL[clash.type].toLowerCase()} day off: ${formatRange(clash.start, clash.end)}`);
    props.onSave(entry);
  };

  const days = half ? 0.5 : start && end && end >= start ? toDayNum(end) - toDayNum(start) + 1 : 0;

  return (
    <Sheet title={init ? 'Edit day off' : 'New day off'} formId="dayoff-form" onClose={props.onClose}>
      <form id="dayoff-form" onSubmit={submit}>
        <div class="segmented" role="radiogroup">
          {DAY_OFF_TYPES.filter((t) => t !== 'floating' || props.floating || init?.type === 'floating').map((t) => (
            <button type="button" key={t} class={type === t ? 'seg active' : 'seg'} onClick={() => setType(t)}>
              {TYPE_LABEL[t]}
            </button>
          ))}
        </div>

        <div class="card form-card">
          <label class="toggle-row">
            <span>Half day</span>
            <input type="checkbox" class="switch" checked={half} onChange={(e) => setHalf(e.currentTarget.checked)} />
          </label>
          <Field label={half ? 'Date' : 'From'}>
            <input type="date" value={start} required onChange={(e) => changeStart(e.currentTarget.value)} />
          </Field>
          {!half && (
            <Field label="To">
              <input type="date" value={end} min={start} required onChange={(e) => setEnd(e.currentTarget.value)} />
            </Field>
          )}
          <Field label="Note">
            <input type="text" value={note} placeholder="Optional" onInput={(e) => setNote(e.currentTarget.value)} />
          </Field>
        </div>

        <p class="hint">{days > 0 ? `${plural(days, 'day')} (every calendar day counts)` : ''}</p>
        {error && <p class="form-error">{error}</p>}

        {init && (
          <button type="button" class="danger-btn" onClick={() => confirm('Delete this day off?') && props.onDelete(init.id)}>
            Delete
          </button>
        )}
      </form>
    </Sheet>
  );
}
