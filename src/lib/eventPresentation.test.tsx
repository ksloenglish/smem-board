import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EventRankingTable } from '../components/EventResults';
import { eventEntry, syntheticEvent } from './event-fixtures';

const css = readFileSync(new URL('../event.css', import.meta.url), 'utf8');
const render = (entries: ReturnType<typeof eventEntry>[], published = false) => renderToStaticMarkup(<EventRankingTable event={syntheticEvent()} entries={entries} published={published} />);

describe('Event banner decorative trophy positioning', () => {
  const baseOrbit = css.match(/^\.event-orbit \{([^}]*)\}/m)?.[1];
  const liveOrbit = css.match(/^\.event-hero-live \.event-orbit \{([^}]*)\}/m)?.[1];
  const mobile = css.slice(css.indexOf('@media screen and (max-width: 639px)'), css.indexOf('@media print'));

  it('centres only the live orbit using a translate before its retained rotation', () => {
    expect(liveOrbit?.trim()).toBe('top: 50%; transform: translateY(-50%) rotate(-12deg);');
    expect(css.indexOf('.event-hero-live .event-orbit {')).toBeGreaterThan(css.indexOf('\n.event-orbit {'));
    expect(baseOrbit).toContain('position: absolute;');
    expect(baseOrbit).toContain('right: -2rem; top: 1.5rem; width: 15rem; height: 15rem;');
    expect(baseOrbit).toContain('transform: rotate(-12deg);');
    expect(baseOrbit).toContain('background: radial-gradient(circle, #fcd34d14, transparent 68%);');
    expect(css).toContain('.event-orbit > svg { width: 5rem; height: 5rem;');
  });

  it('uses two-class live specificity over the later one-class mobile top offset, retaining mobile size/right/opacity', () => {
    expect(css.match(/^\.event-hero-live \.event-orbit \{/gm)).toHaveLength(1);
    expect(mobile).toContain('.event-orbit { right: -4rem; top: -.4rem; width: 10rem; height: 10rem; opacity: .26; z-index: -1; }');
    expect(mobile).toContain('.event-orbit > svg { width: 3rem; height: 3rem; }');
    expect(mobile).not.toMatch(/\.event-hero-live[^}]*\{/);
    expect(mobile).not.toMatch(/\.event-orbit\s*\{[^}]*!important/);
    expect(liveOrbit).not.toContain('!important');
  });

  it('preserves the already centred compact upcoming orbit at both breakpoints', () => {
    expect(css).toContain('.event-hero-upcoming .event-orbit { top: 50%; right: -1rem; width: 9rem; height: 9rem; transform: translateY(-50%) rotate(-12deg); }');
    expect(css).toContain('.event-hero-upcoming .event-orbit > svg { width: 3rem; height: 3rem; }');
    expect(mobile).toContain('.event-hero-upcoming .event-orbit { right: -3rem; width: 8rem; height: 8rem; }');
    expect(css).toContain('.event-hero-upcoming { padding: 1.2rem 1.5rem; border-radius: 1.1rem;');
    expect(mobile).toContain('.event-hero-upcoming { padding: 1rem; }');
  });

  it('leaves closed decorations on the original base offsets without changing banner height', () => {
    expect(css).not.toMatch(/\.event-hero-closed\s+\.event-orbit\s*\{/);
    expect(css).toContain('.event-hero-closed { background: radial-gradient(ellipse at 100% 0%, #815739, transparent 65%), linear-gradient(120deg, #38281f, #6a4228); }');
    expect(baseOrbit).toContain('top: 1.5rem;');
    expect(mobile).toContain('top: -.4rem;');
    expect(liveOrbit).not.toMatch(/(?:height|width|padding|margin|right|opacity)\s*:/);
  });

  it('continues hiding all decorative orbits and the banner background pattern in print', () => {
    const print = css.slice(css.indexOf('@media print'));
    expect(print).toContain('.event-hero::before, .event-orbit { display: none; }');
    expect(print).not.toMatch(/\.event-(?:hero-live|hero-upcoming|orbit)(?:[^}]*)display:\s*(?!none)[a-z]/);
  });
});

const normalRemark = 'Leading 10 students, or all available if fewer. Highlighted positions are provisional.';
function expectValidDescriptions(html: string, expected: string) {
  expect(html).toContain(`aria-describedby="${expected}"`);
  for (const id of expected.split(' ')) expect(html.match(new RegExp(`id="${id}"`, 'g'))).toHaveLength(1);
}

describe('Event conditional ranking captions', () => {
  it.each([0, 1, 5, 10])('omits the normal provisional remark and caption for %i entries but preserves the update', count => {
    const html = render(Array.from({ length: count }, (_, index) => eventEntry(index + 1)));
    expect(html).not.toContain(normalRemark);
    expect(html).not.toContain('event-ranking-caption');
    expect(html).toContain('id="event-ranking-updated"');
    expect(html).toContain('Last updated: <time dateTime="2026-12-23T12:00:00.000Z">23 Dec 2026, 20:00 HKT</time>');
    if (count) expectValidDescriptions(html, 'event-ranking-updated');
    else expect(html).not.toContain('aria-describedby');
  });
  it('preserves the extra-winning-ties notice and both existing description references', () => {
    const rows = [...Array.from({ length: 9 }, (_, index) => eventEntry(index + 1)), ...Array.from({ length: 4 }, (_, index) => eventEntry(10, index + 10))];
    const html = render(rows);
    expect(html).toContain('<p id="event-ranking-caption" class="mb-2 text-sm text-muted-foreground">All provisional winning ties are shown (more than 10 students).</p>');
    expect(html).not.toContain(normalRemark);
    expectValidDescriptions(html, 'event-ranking-caption event-ranking-updated');
  });
  it.each([0, 2, 13])('preserves the published caption and timestamp for %i entries without a provisional update reference', count => {
    const html = render(Array.from({ length: count }, (_, index) => eventEntry(index + 1)), true);
    expect(html).toContain('<p id="event-award-caption" class="mb-2 text-sm text-muted-foreground">Official published winners — full names and all winning ties.</p>');
    expect(html).toContain('print-lastupdated');
    expect(html).not.toContain('event-ranking-updated');
    expect(html).not.toContain('event-ranking-caption');
    expect(html).not.toContain(normalRemark);
    if (count) expectValidDescriptions(html, 'event-award-caption');
    else expect(html).not.toContain('aria-describedby');
  });
});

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
  it('uses fixed measured balanced columns only on desktop, preserving tablet, mobile and print layouts', () => {
    const desktop = css.match(/@media screen and \(min-width: 1024px\)\s*\{([\s\S]*?)\n\}/)?.[1];
    expect(desktop).toBeDefined();
    expect(desktop).toMatch(/\.event-table\s*\{\s*table-layout: fixed;/);
    for (const [selector, property, fallback] of [
      ['first-child', 'rank', 5], ['nth-child(2)', 'student', 44],
      ['nth-child(3)', 'days', 21], ['nth-child(4)', 'first', 15], ['nth-child(5)', 'all', 15],
    ] as const) expect(desktop).toContain(`.event-table th:${selector} { width: var(--event-${property}-width, ${fallback}%); }`);
    expect(desktop).toMatch(/\.event-table th:first-child, \.event-table td:first-child, \.event-table th:nth-child\(n\+3\), \.event-table td:nth-child\(n\+3\)\s*\{\s*white-space: nowrap;/);
    expect(desktop).not.toContain('table-layout: auto');
    expect(desktop).not.toContain('width: 1%');
    expect(desktop).toMatch(/\.event-student\s*\{\s*flex-wrap: nowrap;/);
    expect(desktop).toMatch(/\.event-student > strong, \.event-student > \[lang\]\s*\{\s*min-width: 0;/);
    expect(desktop).toMatch(/\.event-winning-label\s*\{\s*flex-shrink: 0;\s*white-space: nowrap;/);
    expect(css).toContain('.event-table { table-layout: fixed; }');
    expect(css).toContain('.event-table th:nth-child(2) { width: 39%; text-align: left; }');
    expect(css).toContain('@media screen and (max-width: 639px)');
    expect(css).toContain('.event-award-view .event-table { table-layout: fixed !important; }');
    const print = css.slice(css.indexOf('@media print'));
    expect(print).not.toContain('--event-');
    expect(print).not.toContain('flex-wrap: nowrap');
    expect(print).not.toContain('white-space: nowrap');
  });
});
