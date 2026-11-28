import { useMemo, useState } from 'preact/hooks';
import { formatDate, formatRange, todayISO } from '../dates';
import {
  type AppData, type EntryIssues, TYPE_LABEL, dayOffBalanceOn, fmt, remoteStatusOn,
} from '../logic';
import { PageHeader, plural } from '../ui';

export function Summary({ data, issues }: { data: AppData; issues: EntryIssues }) {
  const [date, setDate] = useState(todayISO());
  const rules = data.settings;
  const remote = useMemo(() => remoteStatusOn(date, data.remotes, rules), [date, data.remotes, rules]);
  const bal = useMemo(() => dayOffBalanceOn(date, data.dayOffs, rules), [date, data.dayOffs, rules]);

  const warningList = [
    ...data.dayOffs
      .filter((e) => issues.dayOffs.has(e.id))
      .map((e) => ({ key: e.id, start: e.start, what: `${TYPE_LABEL[e.type]} · ${formatRange(e.start, e.end)}`, msgs: issues.dayOffs.get(e.id)! })),
    ...data.remotes
      .filter((e) => rules.useRemote && issues.remotes.has(e.id))
      .map((e) => ({ key: e.id, start: e.start, what: `Remote ${e.country} · ${formatRange(e.start, e.end)}`, msgs: issues.remotes.get(e.id)! })),
  ].sort((a, b) => a.start.localeCompare(b.start));

  return (
    <>
      <PageHeader title="Summary" />

      <div class="date-picker card">
        <span>Balance on</span>
        <input type="date" value={date} required onChange={(e) => setDate(e.currentTarget.value || todayISO())} />
        {date !== todayISO() && (
          <button type="button" class="link" onClick={() => setDate(todayISO())}>Today</button>
        )}
      </div>
      <p class="hint">Counts everything taken up to and including {formatDate(date)}.</p>

      {rules.useRemote && (
        <>
          <h3 class="section-title">Remote days</h3>
          <div class="card">
            <div class="big-stat">
              <span class={remote.available < 0 ? 'big danger' : remote.available <= 5 ? 'big warn' : 'big'}>
                {remote.available}
              </span>
              <span class="big-label">of {rules.remoteLimit} available</span>
            </div>
            <div class="detail">
              {plural(remote.used, 'day')} used between {formatDate(remote.windowStart, false)} and {formatDate(date, false)}
            </div>
            {remote.nextFreeDate && (
              <div class="detail">
                {rules.remoteRolling
                  ? `Oldest counted day stops counting on ${formatDate(remote.nextFreeDate)}`
                  : `Resets to ${rules.remoteLimit} on ${formatDate(remote.nextFreeDate)}`}
              </div>
            )}
            {remote.available < 0 && <div class="warn-line">⚠ Over the limit by {plural(-remote.available, 'day')}</div>}
          </div>
        </>
      )}

      <h3 class="section-title">Days off · {bal.year}</h3>
      {!bal.tracked ? (
        <div class="card detail">Day-off tracking starts on 1 Jan {rules.firstYear}.</div>
      ) : (
        <>
          <div class="card">
            <div class="big-stat">
              <span class={bal.regularBelowLimit ? 'big danger' : bal.regularNow < 0 ? 'big warn' : 'big'}>
                {fmt(bal.regularNow)}
              </span>
              <span class="big-label">{rules.useAccrual ? 'regular days available now' : 'regular days left this year'}</span>
            </div>
            <div class="detail">
              {fmt(bal.carryover)} carried over + {fmt(bal.accrued)} {rules.useAccrual ? 'accrued' : 'yearly'} − {fmt(bal.regularTaken)} taken
            </div>
            {bal.regularBelowLimit && (
              <div class="warn-line">⚠ Below the −{fmt(rules.maxDeficit)} limit</div>
            )}
          </div>

          <div class="card rows">
            {rules.useAccrual && (
              <Row label="Regular left this year" value={fmt(bal.regularYearLeft)} sub={`of ${fmt(bal.carryover + rules.regularPerYear)}`} />
            )}
            {rules.useFloating && (
              <Row label={rules.floatingPerYear === 1 ? 'Floating day' : 'Floating days'} value={fmt(bal.floatingLeft)} sub={`of ${fmt(rules.floatingPerYear)}`} bad={bal.floatingOver} />
            )}
            {rules.useSickLimit
              ? <Row label="Sick days" value={fmt(bal.sickLeft)} sub={`of ${fmt(rules.sickPerYear)}`} bad={bal.sickOver} />
              : <Row label="Sick days taken" value={fmt(bal.sickTaken)} />}
            {rules.useFloating && (
              <Row label="Total left this year" value={fmt(bal.totalYearLeft)} sub="regular + floating" strong />
            )}
          </div>
        </>
      )}

      {warningList.length > 0 && (
        <>
          <h3 class="section-title">Warnings</h3>
          <div class="card rows">
            {warningList.map((w) => (
              <div class="warning-item" key={w.key}>
                <div class="warning-what">{w.what}</div>
                {w.msgs.map((m) => <div class="warn-line" key={m}>⚠ {m}</div>)}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Row(props: { label: string; value: string; sub?: string; bad?: boolean; strong?: boolean }) {
  return (
    <div class={props.strong ? 'row strong' : 'row'}>
      <span class="row-label">{props.label}</span>
      <span class="row-value">
        <span class={props.bad ? 'danger' : ''}>{props.value}</span>
        {props.sub && <span class="row-sub"> {props.sub}</span>}
      </span>
    </div>
  );
}
