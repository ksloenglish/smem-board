import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EventRankingTable } from '../components/EventResults';
import { eventEntry, syntheticEvent } from './event-fixtures';

const css = readFileSync(new URL('../event.css', import.meta.url), 'utf8');
const render = (entries: ReturnType<typeof eventEntry>[], published = false) => renderToStaticMarkup(<EventRankingTable event={syntheticEvent()} entries={entries} published={published} />);

describe('Event student class and recorded group', () => {
  it.each([false, true])('shows each available group once beside class, including non-winners (published=%s)', published => {
    const rows = [{ ...eventEntry(1), class: '2A', group: '  2A-G1  ' }, { ...eventEntry(4), class: '3B', group: '3B-G2' }];
    const before = JSON.stringify(rows);
    const html = render(rows, published);
    for (const [className, group] of [['2A', '2A-G1'], ['3B', '3B-G2']]) {
      expect(html).toContain(`class="event-class">${className}<span aria-hidden="true"> · </span><span class="event-group"><span class="sr-only">Group: </span>${group}</span>`);
      expect(html.split(group)).toHaveLength(2);
    }
    expect(html.match(/class="event-group"/g)).toHaveLength(2);
    expect(html.match(/class="event-winning-label"/g)).toHaveLength(1);
    expect(html).toContain(published ? '>Winner</span>' : '>Provisional winner</span>');
    expect(JSON.stringify(rows)).toBe(before);
  });
  it.each([undefined, '', '   '])('keeps legacy/blank groups class-only with no dangling separator (%j)', group => {
    const entry = { ...eventEntry(1), class: '2A', ...(group === undefined ? {} : { group }) };
    for (const published of [false, true]) {
      const html = render([entry], published);
      expect(html).toContain('class="event-class">2A</span>');
      expect(html).not.toContain('event-group'); expect(html).not.toContain(' · ');
      expect(html).not.toContain('undefined'); expect(html).not.toContain('null');
    }
  });
  it('escapes group text, preserves long values and retains the class fallback', () => {
    const group = '<b>Synthetic & Group</b>-' + 'G'.repeat(100);
    const html = render([{ ...eventEntry(1), class: '', group }]);
    expect(html).toContain('class="event-class">—<span');
    expect(html).toContain('&lt;b&gt;Synthetic &amp; Group&lt;/b&gt;-' + 'G'.repeat(100));
    expect(html).not.toContain('<b>Synthetic');
  });
});

describe('Event metric and header presentation', () => {
  it.each([false, true])('keeps full headers and metric values with separately identifiable mobile labels (published=%s)', published => {
    const html = render([{ ...eventEntry(1), daysWithExerciseDone: 12, firstAttempted: 123, allAttempted: 12345 }], published);
    for (const [label, value] of [['Days with Exercise Done', '12'], ['First Attempted', '123'], ['All Attempted', '12,345']]) {
      expect(html).toContain(`<th scope="col">${label}</th>`);
      expect(html).toContain(`<td data-label="${label}"><span class="event-metric-label" aria-hidden="true">${label}</span><span class="event-metric-value">${value}</span></td>`);
    }
    expect(html).toContain('event-table-frame');
    expect(html.match(/<td/g)).toHaveLength(5);
  });
  it('paints the winner stripe without introducing a structural collapsed-cell border', () => {
    expect(css).toMatch(/\.event-table thead\s*\{\s*background: #bc4a18;/);
    expect(css).toMatch(/\.event-table \.event-winning td:first-child\s*\{\s*box-shadow: inset 3px 0 0 #d97706;/);
    expect(css).not.toMatch(/\.event-table \.event-winning td:first-child\s*\{[^}]*border-left: 3px/);
  });
  it('reserves readable two-line label space and bottom-aligns values without clipping', () => {
    expect(css).toMatch(/\.event-metric-label\s*\{[^}]*min-height: 2\.5em;[^}]*line-height: 1\.25;/);
    expect(css).toMatch(/\.event-metric-value\s*\{[^}]*margin-top: auto;/);
    expect(css).not.toContain('content: attr(data-label)');
    expect(css).not.toMatch(/\.event-metric-label\s*\{(?:[^}]*;)?\s*height\s*:/);
  });
});
