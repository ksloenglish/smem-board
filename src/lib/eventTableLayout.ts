import { useLayoutEffect, type RefObject } from 'react';
import type { EventEntry } from '../types';

export type EventTableColumns = { rank: number; student: number; metrics: [number, number, number] };
const positive = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;

/** Fit ordinary identities, cap exceptional text, then equalise stats above their intrinsic minima. */
export function allocateEventTableColumns(width: number, rankMinimum: number, studentWanted: number, metricMinimums: readonly [number, number, number]): EventTableColumns {
  width = positive(width);
  const rank = Math.min(width, positive(rankMinimum));
  const minima = metricMinimums.map(positive);
  const minimumTotal = minima.reduce((sum, value) => sum + value, 0);
  const available = width - rank;
  if (available < minimumTotal) {
    const scale = minimumTotal ? available / minimumTotal : 0;
    return { rank, student: 0, metrics: minima.map(value => value * scale) as [number, number, number] };
  }
  const student = Math.min(positive(studentWanted), width * .5, available - minimumTotal);
  const metrics: [number, number, number] = [0, 0, 0];
  let remaining = available - student;
  let open = [0, 1, 2];
  while (open.length) {
    const share = remaining / open.length;
    const constrained = open.filter(index => minima[index] > share);
    if (!constrained.length) {
      for (const index of open) metrics[index] = share;
      break;
    }
    for (const index of constrained) { metrics[index] = minima[index]; remaining -= minima[index]; }
    open = open.filter(index => !constrained.includes(index));
  }
  return { rank, student, metrics };
}

const properties = ['--event-rank-width', '--event-student-width', '--event-days-width', '--event-first-width', '--event-all-width'];
const horizontalPadding = (element: Element) => {
  const style = getComputedStyle(element);
  return parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
};
const textWidth = (element: Element) => {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect().width;
};

/** Layout only: no provider calls, student-data persistence or ranking mutations. */
export function useBalancedEventTable(tableRef: RefObject<HTMLTableElement | null>, entries: EventEntry[], published: boolean) {
  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const desktop = window.matchMedia('screen and (min-width: 1024px)');
    let active = true;
    let frame = 0;
    let last = '';
    const clear = () => {
      for (const property of properties) table.style.removeProperty(property);
      delete table.dataset.eventColumnLayout;
      last = '';
    };
    const measure = () => {
      if (!active) return;
      if (!desktop.matches) { clear(); return; }
      // A fixed table can retain its old summed pixel widths while shrinking.
      // Measure the containing frame, not the table's stale intrinsic width.
      const container = table.parentElement;
      const width = container ? container.clientWidth - horizontalPadding(container) : table.clientWidth;
      if (!width) return;
      const headers = [...table.querySelectorAll<HTMLTableCellElement>('thead th')];
      const rows = [...table.querySelectorAll<HTMLTableRowElement>('tbody tr')];
      if (headers.length !== 5 || !rows.length) return;
      const rank = Math.ceil(Math.max(textWidth(headers[0]) + horizontalPadding(headers[0]), ...rows.map(row => row.cells[0].querySelector('.event-rank')!.getBoundingClientRect().width + horizontalPadding(row.cells[0]))));
      const minima = [2, 3, 4].map(index => Math.ceil(Math.max(textWidth(headers[index]) + horizontalPadding(headers[index]), ...rows.map(row => textWidth(row.cells[index].querySelector('.event-metric-value')!) + horizontalPadding(row.cells[index]))))) as [number, number, number];
      let wanted = 0;
      for (const row of rows) {
        const cell = row.cells[1];
        const identity = cell.querySelector<HTMLElement>('.event-student');
        if (!identity) continue;
        // The temporary invisible clone inherits exact fonts/icons but cannot resize the table.
        const clone = identity.cloneNode(true) as HTMLElement;
        Object.assign(clone.style, { position: 'fixed', left: '-10000px', top: '0', visibility: 'hidden', pointerEvents: 'none', width: 'max-content', minWidth: 'max-content', maxWidth: 'none', flexWrap: 'nowrap' });
        clone.setAttribute('aria-hidden', 'true');
        for (const child of [...clone.children] as HTMLElement[]) Object.assign(child.style, { flex: 'none', width: 'auto', minWidth: 'max-content', maxWidth: 'none', whiteSpace: 'nowrap' });
        cell.appendChild(clone);
        try { wanted = Math.max(wanted, clone.getBoundingClientRect().width + horizontalPadding(cell) + 2); }
        finally { clone.remove(); }
      }
      const columns = allocateEventTableColumns(width, rank, Math.ceil(wanted), minima);
      const values = [columns.rank, columns.student, ...columns.metrics].map(value => `${value.toFixed(3)}px`);
      const signature = values.join('|');
      if (signature === last) return;
      last = signature;
      properties.forEach((property, index) => table.style.setProperty(property, values[index]));
      table.dataset.eventColumnLayout = 'balanced';
    };
    const schedule = () => {
      if (!active) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(table.parentElement ?? table);
    window.addEventListener('resize', schedule);
    desktop.addEventListener('change', schedule);
    document.fonts?.addEventListener('loadingdone', schedule);
    void document.fonts?.ready.then(schedule);
    measure();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
      desktop.removeEventListener('change', schedule);
      document.fonts?.removeEventListener('loadingdone', schedule);
      clear();
    };
  }, [tableRef, entries, published]);
}
