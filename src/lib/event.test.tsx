import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LeaderboardPage } from '../LeaderboardPage';
import { AwardsPage } from '../AwardsPage';
import { EventView } from '../components/EventView';
import { EventRankingTable, EventSummary } from '../components/EventResults';
import { eventAwardPeriod, eventAwardPeriodKey, eventDisplayEntries, eventPeriodLabel, eventState, matchingPublishedEvent } from './event';
import { groupAwardPeriods } from './awardPeriodArchive';
import { publicViewForPath, publicViewHref } from './route';
import { eventEntry, hkt, syntheticEvent, syntheticPeriod, syntheticSnapshot } from './event-fixtures';

const event = syntheticEvent();
describe('public event contract and ranking presentation', () => {
  it('uses exact event paths and retains existing routes', () => {
    for (const path of ['/smem-board/event', '/smem-board/event/']) expect(publicViewForPath(path, '/smem-board/')).toBe('event');
    expect(publicViewHref('event', '/smem-board/')).toBe('/smem-board/event/');
    expect(publicViewForPath('/event/', '/smem-board/')).toBe('leaderboards');
    expect(publicViewForPath('/smem-board/event-history/', '/smem-board/')).toBe('leaderboards');
    expect(publicViewHref('awards', '/smem-board/')).toBe('/smem-board/awards/');
  });
  it('includes the start and end instants; HKT periods cross calendar years correctly', () => {
    expect(eventState(event, event.startMs - 1)).toBe('upcoming');
    expect(eventState(event, event.startMs)).toBe('live');
    expect(eventState(event, event.endMs)).toBe('live');
    expect(eventState(event, event.endMs + 1)).toBe('closed');
    expect(eventPeriodLabel(event)).toBe('20 December 2026 at 00:00 – 2 January 2027 at 23:59 HKT');
  });
  it('normally shows ten students, with all ties at a winning rank highlighted', () => {
    const entries = eventDisplayEntries(event);
    expect(entries).toHaveLength(10);
    expect(entries.filter(entry => entry.rank <= event.winningPlaces)).toHaveLength(4);
    const html = renderToStaticMarkup(<EventRankingTable event={event} entries={entries} />);
    expect(html.match(/Provisional winner/g)).toHaveLength(4);
    expect(html).not.toContain('Synthetic Student 11');
  });
  it('shows every winning tie when winners exceed ten, but no extra non-winners', () => {
    const many = syntheticEvent({ winningPlaces: 10, entries: [...Array.from({ length: 9 }, (_, i) => eventEntry(i + 1)), ...Array.from({ length: 4 }, (_, i) => eventEntry(10, i + 10)), eventEntry(14, 99)] });
    const before = JSON.stringify(many.entries);
    expect(eventDisplayEntries(many)).toHaveLength(13);
    expect(eventDisplayEntries(many).every(entry => entry.rank <= 10)).toBe(true);
    expect(JSON.stringify(many.entries)).toBe(before);
  });
  it('supports empty and short live lists', () => {
    for (const n of [0, 1, 5]) expect(eventDisplayEntries(syntheticEvent({ entries: event.entries.slice(0, n) }))).toHaveLength(n);
    const html = renderToStaticMarkup(<EventView event={syntheticEvent({ entries: [] })} onAwards={() => {}} nowMs={event.startMs} />);
    expect(html).toContain('Your next practice');
  });
  it('never shows event entries before the starting time even if a feed contains them', () => {
    const html = renderToStaticMarkup(<EventView event={event} onAwards={() => {}} nowMs={event.startMs - 1} />);
    expect(html).toContain('Coming soon'); expect(html).not.toContain('<table'); expect(html).not.toContain('Synthetic Student');
    expect(html).toContain('Last updated:'); expect(html).toContain('20:00'); expect(html).toContain('08:00 &amp; 20:00 HKT');
  });
  it('removes requested promotional copy without leaving empty upcoming hero sections', () => {
    const html = renderToStaticMarkup(<EventView event={event} onAwards={() => {}} nowMs={event.startMs - 1} />);
    for (const text of ['A new challenge is on the horizon', 'Get ready. Build your word power.', 'Your event activity counts from the starting time below.', `Top ${event.winningPlaces}, inclusive of ties`, 'cumulative lifetime total']) expect(html).not.toContain(text);
    expect(html).not.toContain('event-kicker'); expect(html).not.toContain('event-intro');
    expect(html).toContain(event.title); expect(html).toContain(event.prize); expect(html).toContain(`Top ${event.winningPlaces} — including all ties`);
  });
  it('puts Event before monthly selectors with one conditional separator; legacy data has neither', () => {
    const html = renderToStaticMarkup(<LeaderboardPage snapshot={syntheticSnapshot({ event })} onAwards={() => {}} />);
    expect(html).toMatch(/Event<\/a><span[^>]*data-event-separator="true"[^>]*><\/span><span[^>]*>Monthly<\/span>/);
    expect(html.match(/data-event-separator="true"/g)).toHaveLength(1);
    expect(html).toContain('role="separator" aria-orientation="vertical"');
    expect(html).toContain(`href="${publicViewHref('event', import.meta.env.BASE_URL)}"`);
    for (const extra of [{}, { event: null }]) {
      const legacy = renderToStaticMarkup(<LeaderboardPage snapshot={syntheticSnapshot(extra)} onAwards={() => {}} eventActive />);
      expect(legacy).not.toContain('event-menu-link'); expect(legacy).not.toContain('data-event-separator'); expect(legacy).toContain('No event is currently enabled');
    }
  });
  it('uses exact metric labels and retains the lifetime explanation only in published Awards', () => {
    for (const published of [false, true]) {
      const html = renderToStaticMarkup(<EventRankingTable event={event} entries={event.entries.slice(0, 2)} published={published} />);
      expect(html).toContain('>Days with Exercise Done</th>'); expect(html).toContain('>First Attempted</th>'); expect(html).toContain('>All Attempted</th>');
      expect(html).not.toMatch(/<th[^>]*>[^<]*(?:Lifetime|event period)/);
    }
    const html = renderToStaticMarkup(<EventSummary event={{ ...event, criteria: ['allAttempted', 'daysWithExerciseDone', 'firstAttempted'] }} />);
    expect(html.indexOf('1.</strong>All Attempted')).toBeLessThan(html.indexOf('2.</strong>Days with Exercise Done'));
    expect(html).not.toContain('cumulative lifetime total'); expect(html).toContain('School-wide'); expect(html).toContain('Top 3');
    const published = renderToStaticMarkup(<EventSummary event={event} published />);
    expect(published).toContain('cumulative lifetime total');
  });
  it('keeps closed tab results provisional and directs matching publications to Awards', () => {
    const publication = { ...event, entries: event.entries.filter(entry => entry.rank <= event.winningPlaces) };
    expect(matchingPublishedEvent(event, [publication])).toBe(publication);
    expect(matchingPublishedEvent(event, [{ ...publication, key: 'other' }])).toBeUndefined();
    const html = renderToStaticMarkup(<EventView event={event} publication={publication} onAwards={() => {}} nowMs={event.endMs + 1} />);
    expect(html).toContain('Event closed'); expect(html).toContain('Provisional winner'); expect(html).toContain(`${publicViewHref('awards', import.meta.env.BASE_URL)}?event=synthetic-challenge`);
    expect(html).not.toContain('Official published winners.');
  });
});

describe('published event Awards integration', () => {
  const publication = syntheticEvent({ entries: event.entries.filter(entry => entry.rank <= event.winningPlaces) });
  it('shows Event in Awards navigation only when the event is enabled', () => {
    for (const enabled of [true, false]) {
      const html = renderToStaticMarkup(<AwardsPage snapshot={syntheticSnapshot({ event: enabled ? event : null, eventAwards: [publication] })} onHome={() => {}} />);
      expect(html.includes('event-menu-link')).toBe(enabled);
      if (enabled) expect(html).toContain(`href="${publicViewHref('event', import.meta.env.BASE_URL)}"`);
    }
  });
  it('selects only explicitly published events, never the active event, in global latest three', () => {
    const rows = [syntheticPeriod('Later regular', hkt('2027-02-28T23:59:59')), syntheticPeriod('Earlier regular', hkt('2026-12-31T23:59:59')), syntheticPeriod('Old regular', hkt('2026-11-30T23:59:59')), syntheticPeriod('Draft', hkt('2027-03-31T23:59:59'), '2026-27', { published: false })];
    const grouped = groupAwardPeriods([...rows, eventAwardPeriod(publication)]);
    expect(grouped.recent.map(period => period.label)).toEqual(['Later regular', publication.title, 'Earlier regular']);
    expect(grouped.archive[0][1].map(period => period.label)).toEqual(['Old regular']);
    const html = renderToStaticMarkup(<AwardsPage snapshot={syntheticSnapshot({ event, awards: { periods: rows, winnersByPeriod: {} } })} onHome={() => {}} />);
    expect(html).not.toContain(event.title); expect(html).not.toContain('Draft');
  });
  it('supports event-only published awards, full title, dates and every winning tie', () => {
    const html = renderToStaticMarkup(<AwardsPage snapshot={syntheticSnapshot({ eventAwards: [publication] })} onHome={() => {}} />);
    expect(html).toContain(`Results: ${publication.title}`); expect(html).toContain('20 December 2026'); expect(html).toContain('2 January 2027');
    expect(html.match(/<tr/g)).toHaveLength(5); expect(html).toContain('Synthetic Student 4'); expect(html).not.toContain('Provisional');
    expect(html).not.toContain('Awards archive'); expect(html).toContain('Official published winners');
  });
  it('retains old events in their recorded school-year archive, with selected results before archive', () => {
    const old = syntheticEvent({ ...publication, key: 'older-event', title: 'Synthetic Summer Word Challenge', schoolYear: '2025-26', endMs: hkt('2026-08-31T23:59:59'), startMs: hkt('2026-08-01T00:00:00') });
    const rows = ['October', 'November', 'December'].map((label, index) => syntheticPeriod(label, hkt(`2026-${10 + index}-28T23:59:59`)));
    const html = renderToStaticMarkup(<AwardsPage snapshot={syntheticSnapshot({ eventAwards: [old], awards: { periods: rows, winnersByPeriod: {} } })} onHome={() => {}} initialKey={eventAwardPeriodKey(old.key)} />);
    expect(html).toContain('Selected: Synthetic Summer Word Challenge'); expect(html).toContain('School year 2025-26');
    expect(html.indexOf('Results: Synthetic Summer Word Challenge')).toBeLessThan(html.indexOf('Awards archive'));
    expect(html).toContain('no-print'); expect(html).toContain('aria-pressed="true"');
  });
});
