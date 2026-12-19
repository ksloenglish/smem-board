import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LeaderboardPage } from '../LeaderboardPage';
import { AwardsPage } from '../AwardsPage';
import { EventView } from '../components/EventView';
import { EventRankingTable, EventSummary } from '../components/EventResults';
import { eventAwardPeriod, eventAwardPeriodKey, eventAwardsLabel, eventDisplayEntries, eventEligibleForms, eventEligibilityLabel, eventPeriodLabel, eventScopeLabel, eventState, matchingPublishedEvent } from './event';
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
    expect(eventPeriodLabel(event)).toBe('20 Dec 2026-2 Jan 2027');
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
    expect(html).toContain('Last updated: 23 Dec 2026, 20:00 HKT');
    expect(html).not.toContain('08:00 &amp; 20:00 HKT'); expect(html).not.toContain('event-hero-foot');
  });
  it('removes requested promotional copy without leaving empty upcoming hero sections', () => {
    const html = renderToStaticMarkup(<EventView event={event} onAwards={() => {}} nowMs={event.startMs - 1} />);
    for (const text of ['A new challenge is on the horizon', 'Get ready. Build your word power.', 'Your event activity counts from the starting time below.', `Top ${event.winningPlaces}, inclusive of ties`, 'cumulative lifetime total']) expect(html).not.toContain(text);
    expect(html).not.toContain('event-kicker'); expect(html).not.toContain('event-intro');
    expect(html).toContain(event.title); expect(html).toContain(event.prize); expect(html).toContain(`(${event.winningPlaces} Winners)`);
  });
  it('removes only the live subheading and paragraph, keeping the title, status and kicker with no empty nodes', () => {
    const html = renderToStaticMarkup(<EventView event={event} onAwards={() => {}} nowMs={event.startMs} />);
    const hero = html.slice(html.indexOf('<section class="event-hero'), html.indexOf('</section>') + 10);
    expect(hero).toContain(`<h2 id="event-title" class="font-display">${event.title}</h2>`);
    expect(hero).toContain('Live event'); expect(hero).toContain('School-wide');
    expect(hero).toContain('<p class="event-kicker">Every practice day counts</p>');
    expect(hero).not.toContain('<h3'); expect(hero).not.toContain('event-intro');
    for (const removed of ['Bring your best. Rise together.', 'The challenge is on. Build your streak, grow your vocabulary and aim for a winning position.']) expect(html).not.toContain(removed);
    expect(html).toContain('Competition period:'); expect(html).toContain('Provisional winner');
  });
  it('removes the refresh schedule and its footer in every hero state, without changing upcoming or closed copy', () => {
    for (const [nowMs, label, kicker, title, intro] of [
      [event.startMs - 1, 'Coming soon', null, null, null],
      [event.startMs, 'Live event', 'Every practice day counts', null, null],
      [event.endMs + 1, 'Event closed', 'The challenge has finished', 'Great effort. The next chapter is Awards.', 'The event period is over. Thank you for taking part.'],
    ] as const) {
      const html = renderToStaticMarkup(<EventView event={event} onAwards={() => {}} nowMs={nowMs} />);
      const hero = html.slice(html.indexOf('<section class="event-hero'), html.indexOf('</section>') + 10);
      const text = html.replace(/<[^>]+>/g, '');
      expect(hero).toContain(label); expect(hero).toContain(`<h2 id="event-title" class="font-display">${event.title}</h2>`);
      if (kicker) expect(hero).toContain(`<p class="event-kicker">${kicker}</p>`);
      else expect(hero).not.toContain('event-kicker');
      expect(text).not.toMatch(/08:00\s*(?:&amp;|&|and|or)\s*20:00|refresh|schedule|twice daily/i);
      expect(html).not.toContain('event-hero-foot'); expect(html).not.toContain('event-refresh');
      if (title && intro) { expect(hero).toContain(`<h3>${title}</h3>`); expect(hero).toContain(`<p class="event-intro">${intro}</p>`); }
      else { expect(hero).not.toContain('<h3'); expect(hero).not.toContain('event-intro'); }
      if (nowMs < event.startMs) {
        expect(html).toContain('The starting line is almost here');
        expect(html).toContain('No event rankings are shown before the competition starts.');
      }
    }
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
  it('uses unchanged metric labels without header suffixes and keeps ranking criteria outside metadata', () => {
    for (const published of [false, true]) {
      const html = renderToStaticMarkup(<EventRankingTable event={event} entries={event.entries.slice(0, 2)} published={published} />);
      expect(html).toContain('>Days with Exercise Done</th>'); expect(html).toContain('>First Attempted</th>'); expect(html).toContain('>All Attempted</th>');
      expect(html).not.toMatch(/<th[^>]*>[^<]*(?:Lifetime|event period)/);
      expect(html).not.toMatch(/<th[^>]*>[^<]*<span/);
    }
    const html = renderToStaticMarkup(<EventSummary event={{ ...event, criteria: ['allAttempted', 'daysWithExerciseDone', 'firstAttempted'] }} />);
    expect(html).toContain('<ol class="event-priorities"><li>All Attempted Words</li><li>Days with Exercise Done</li><li>First Attempted Words</li></ol>');
    expect(html).not.toContain('cumulative lifetime total'); expect(html).toContain('Eligibility:</strong> S1 - S6');
    expect(html).toContain('<details class="event-ranking-priority no-print">');
    expect(html).toContain('<span>Ranking priority</span>'); expect(html).not.toContain('highest first');
    expect(html).not.toMatch(/<details[^>]*\bopen(?:=|[ >])/);
    expect(html).not.toMatch(/<summary[^>]*aria-hidden/);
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

describe('event ranking update timestamp', () => {
  it('shows one exact event-derived HKT timestamp above live and closed tables, with semantic time and description links', () => {
    vi.useFakeTimers();
    vi.setSystemTime(hkt('2027-02-11T11:31:00'));
    try {
      const updated = syntheticEvent({ updatedAt: hkt('2026-12-24T00:07:00') });
      const snapshot = syntheticSnapshot({ event: updated, generatedAt: hkt('2026-12-25T08:11:00') });
      for (const nowMs of [updated.startMs, updated.endMs + 1]) {
        const html = renderToStaticMarkup(<LeaderboardPage snapshot={snapshot} eventActive onAwards={() => {}} nowMs={nowMs} />);
        const timestamp = html.match(/<p id="event-ranking-updated"[^>]*>.*?<\/p>/)?.[0];
        expect(timestamp).toBe('<p id="event-ranking-updated" class="mb-2 text-xs text-muted-foreground">Last updated: <time dateTime="2026-12-23T16:07:00.000Z">24 Dec 2026, 00:07 HKT</time></p>');
        expect(html.match(/Last updated:/g)).toHaveLength(1);
        expect(html.match(/24 Dec 2026, 00:07 HKT/g)).toHaveLength(1);
        expect(html.match(/id="event-ranking-updated"/g)).toHaveLength(1);
        expect(html.indexOf(timestamp!)).toBeLessThan(html.indexOf('<table'));
        expect(html).toContain('aria-describedby="event-ranking-updated"');
        expect(html).not.toContain('event-ranking-caption');
        expect(html).not.toContain('print-lastupdated');
        expect(html).not.toContain('25 Dec 2026, 08:11'); expect(html).not.toContain('11 Feb 2027, 11:31');
      }
    } finally { vi.useRealTimers(); }
  });
  it.each([0, 2])('honestly labels null timestamps without a fabricated time, including %i-entry rankings', count => {
    const emptyUpdate = syntheticEvent({ updatedAt: null, entries: event.entries.slice(0, count) });
    const html = renderToStaticMarkup(<EventRankingTable event={emptyUpdate} entries={emptyUpdate.entries} />);
    expect(html).toContain('<p id="event-ranking-updated" class="mb-2 text-xs text-muted-foreground">Last updated: Not updated yet</p>');
    expect(html.match(/Last updated:/g)).toHaveLength(1);
    expect(html).not.toContain('<time'); expect(html).not.toContain('dateTime='); expect(html).not.toContain('HKT'); expect(html).not.toContain('print-lastupdated');
    if (count) {
      expect(html.indexOf('id="event-ranking-updated"')).toBeLessThan(html.indexOf('<table'));
      expect(html).toContain('aria-describedby="event-ranking-updated"');
      expect(html).not.toContain('event-ranking-caption');
    } else expect(html).toContain('Your next practice could put you on the board.');
  });
  it.each([event.updatedAt, null])('preserves the original published timestamp only below the table, including %s', updatedAt => {
    const published = syntheticEvent({ updatedAt });
    const html = renderToStaticMarkup(<EventRankingTable event={published} entries={published.entries.slice(0, 2)} published />);
    const expected = updatedAt === null ? '— HKT' : '23 Dec 2026, 20:00 HKT';
    expect(html).toContain(`<p class="print-lastupdated mt-4 text-right text-xs text-muted-foreground">Last updated: ${expected}</p>`);
    expect(html.match(/Last updated:/g)).toHaveLength(1);
    expect(html.indexOf('print-lastupdated')).toBeGreaterThan(html.indexOf('</table>'));
    expect(html).toContain('aria-describedby="event-award-caption"');
    expect(html).not.toContain('event-ranking-updated'); expect(html).not.toContain('<time'); expect(html).not.toContain('Not updated yet');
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
    expect(html).toContain(`Results: ${publication.title}`); expect(html).toContain('20 Dec 2026-2 Jan 2027');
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

describe('compact event metadata and eligibility', () => {
  it.each([
    [[1, 2, 3, 4, 5, 6], 'S1 - S6'],
    [[1, 2, 3, 5], 'S1 - S3, S5'],
    [[6, 2, 1, 5], 'S1 - S2, S5 - S6'],
    [[1, 3, 5], 'S1, S3, S5'],
    [[4], 'S4'],
  ])('compresses only contiguous forms %# without mutating the snapshot', (forms, expected) => {
    const eligibleForms = forms as number[];
    const before = [...eligibleForms];
    const scoped = syntheticEvent({ eligibleForms });
    expect(eventEligibilityLabel(scoped)).toBe(expected);
    expect(eligibleForms).toEqual(before);
    expect(eventScopeLabel(scoped)).toBe(eligibleForms.length === 6 ? 'School-wide' : expected);
  });
  it('defaults legacy omission to all six, never inferring scope from a winner or hidden regular S6 board', () => {
    const legacy = syntheticEvent({ entries: [eventEntry(1, 1)] });
    expect(eventEligibleForms(legacy)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(eventEligibilityLabel(legacy)).toBe('S1 - S6');
    const html = renderToStaticMarkup(<EventView event={legacy} onAwards={() => {}} nowMs={legacy.startMs} />);
    expect(html).toContain('School-wide'); expect(html).toContain('Eligibility:</strong> S1 - S6');
  });
  it('uses dynamic prize and singular/plural selection counts, not the tie-inclusive number of rows', () => {
    expect(eventAwardsLabel(syntheticEvent({ prize: 'KODAK SlideTag', winningPlaces: 5 }))).toBe('KODAK SlideTag (5 Winners)');
    expect(eventAwardsLabel(syntheticEvent({ prize: 'Certificate', winningPlaces: 1, entries: [eventEntry(1, 1), eventEntry(1, 2)] }))).toBe('Certificate (1 Winner)');
  });
  it('contains exactly the requested three current Christmas lines, without times, notes or ranking criteria in the card', () => {
    const christmas = syntheticEvent({ title: 'Christmas Word Challenge', startMs: hkt('2026-12-18T00:00:00'), endMs: hkt('2026-12-31T23:59:59'), prize: 'KODAK SlideTag', winningPlaces: 5, eligibleForms: [1, 2, 3, 4, 5, 6] });
    const html = renderToStaticMarkup(<EventSummary event={christmas} />);
    const card = html.slice(0, html.indexOf('</section>') + 10);
    const text = card.replace(/<[^>]+>/g, '');
    expect(card.match(/<p /g)).toHaveLength(3);
    expect(text).toBe('Competition period: 18-31 Dec 2026Awards: KODAK SlideTag (5 Winners)Eligibility: S1 - S6');
    for (const excluded of ['Ranking priority', 'provisional', 'Official', 'HKT', '00:00', '23:59', 'All forms', 'including all ties', 'cumulative']) expect(card).not.toContain(excluded);
    expect(eventPeriodLabel(syntheticEvent({ startMs: Date.parse('2026-12-17T16:00:00Z'), endMs: Date.parse('2026-12-31T15:59:59Z') }))).toBe('18-31 Dec 2026');
  });
  it('renders subset scope accurately in every hero state and historical pinned Awards', () => {
    const scoped = syntheticEvent({ eligibleForms: [1, 2, 3, 5], entries: [eventEntry(1, 6), eventEntry(3, 2), eventEntry(3, 4)] });
    for (const nowMs of [scoped.startMs - 1, scoped.startMs, scoped.endMs + 1]) {
      const html = renderToStaticMarkup(<EventView event={scoped} onAwards={() => {}} nowMs={nowMs} />);
      expect(html).toContain('S1 - S3, S5'); expect(html).not.toContain('School-wide'); expect(html).not.toContain('All forms');
    }
    const html = renderToStaticMarkup(<AwardsPage snapshot={syntheticSnapshot({ eventAwards: [scoped] })} onHome={() => {}} initialKey={eventAwardPeriodKey(scoped.key)} />);
    expect(html).toContain('Eligibility:</strong> S1 - S3, S5'); expect(html).not.toContain('School-wide');
    expect(html).toContain('Official published winners'); expect(html).not.toContain('Provisional');
    expect(html.match(/event-winning-label/g)).toHaveLength(3);
  });
});
