import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';

export function PageHeader({ title, action }: { title: string; action?: ComponentChildren }) {
  return (
    <header class="page-header">
      <h1>{title}</h1>
      {action}
    </header>
  );
}

export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" class="add-btn" aria-label={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
      </svg>
    </button>
  );
}

/** Bottom sheet with Cancel / title / Save; Save submits the form with id `formId`. */
export function Sheet(props: { title: string; formId: string; onClose: () => void; children: ComponentChildren }) {
  useEffect(() => {
    document.body.classList.add('no-scroll');
    return () => document.body.classList.remove('no-scroll');
  }, []);
  return (
    <div class="sheet-backdrop" onClick={props.onClose}>
      <div class="sheet" role="dialog" aria-label={props.title} onClick={(e) => e.stopPropagation()}>
        <div class="sheet-header">
          <button type="button" class="link" onClick={props.onClose}>Cancel</button>
          <h2>{props.title}</h2>
          <button type="submit" class="link strong" form={props.formId}>Save</button>
        </div>
        <div class="sheet-body">{props.children}</div>
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <label class="field">
      <span class="field-label">{label}</span>
      {children}
    </label>
  );
}

export function Warnings({ items }: { items: string[] | undefined }) {
  if (!items?.length) return null;
  return (
    <ul class="warnings">
      {items.map((w) => <li key={w}>⚠ {w}</li>)}
    </ul>
  );
}

export function plural(n: number, word: string): string {
  if (n === 0.5) return `½ ${word}`;
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** Group items by the year of their start date, newest year and newest entry first. */
export function groupByYear<T extends { start: string }>(items: T[]): { year: number; items: T[] }[] {
  const sorted = [...items].sort((a, b) => (a.start < b.start ? 1 : a.start > b.start ? -1 : 0));
  const groups: { year: number; items: T[] }[] = [];
  for (const item of sorted) {
    const year = Number(item.start.slice(0, 4));
    const last = groups[groups.length - 1];
    if (last?.year === year) last.items.push(item);
    else groups.push({ year, items: [item] });
  }
  return groups;
}
