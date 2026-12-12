import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AwardsPage } from '../AwardsPage';
import { LeaderboardPage } from '../LeaderboardPage';
import { EventSummary } from '../components/EventResults';
import { EventView } from '../components/EventView';
import { EVENT_CRITERIA, eventDisplayEntries } from './event';
import { syntheticEvent, syntheticSnapshot } from './event-fixtures';
import { assertPublicEvent, assertPublicSnapshot, safeEventDetailsUrl } from './publicSnapshotContract.mjs';

const detailsUrl = 'https://example.org/event-details';
const invalidUrls: unknown[] = [
  undefined, '', '   ', 12, {}, [], true,
  'javascript:alert(1)', 'data:text/html,unsafe', 'ftp://example.org/event-details',
  '/event-details', 'event-details', '//example.org/event-details',
  'https://user@example.org/event-details', 'https://user:pass@example.org/event-details',
  'https://:pass@example.org/event-details', 'https://@example.org/event-details',
  'https://example.org:bad/event-details', 'https://', 'https:///example.org/event-details',
  'https://example.org\\event-details', 'https://example.org\nevent-details',
  '\thttps://example.org/event-details', 'https://example.org/event-details\r',
  'https://example.org/\u0000details', 'https://example.org/\u007fdetails', 'https://example.org/\u0085details',
  'https://example.org/' + 'a'.repeat(2049),
];
const stripTags = (html: string) => html.replace(/<[^>]+>/g, '');

describe('safe public Event details URLs', () => {
  it.each([detailsUrl, 'http://example.org/event-details', 'HTTPS://example.org/event-details?x=1#rules', 'https://example.org?contact=events@example.org#rules'])('accepts absolute HTTP(S) URL %s and trims spaces', value => {
    expect(safeEventDetailsUrl(value)).toBe(value);
    expect(safeEventDetailsUrl(`  ${value}  `)).toBe(value);
  });
  it('enforces the 2048-character maximum after trimming', () => {
    const exact = 'https://example.org/' + 'a'.repeat(2048 - 'https://example.org/'.length);
    expect(safeEventDetailsUrl(` ${exact} `)).toBe(exact);
    expect(safeEventDetailsUrl(exact + 'a')).toBeNull();
  });
  it.each([null, ...invalidUrls])('rejects unsafe or absent URL case %# without throwing', value => {
    expect(safeEventDetailsUrl(value)).toBeNull();
  });
  it('accepts omitted/null legacy links and safe optional links with or without eligibility in active and published snapshots', () => {
    for (const link of [{}, { detailsUrl: null }, { detailsUrl }, { detailsUrl: ` ${detailsUrl} ` }]) {
      for (const scope of [{}, { eligibleForms: [1, 3, 5] }]) {
        const event = syntheticEvent({ ...link, ...scope, entries: [] });
        const before = JSON.stringify(event);
        expect(() => assertPublicEvent(event)).not.toThrow();
        expect(() => assertPublicSnapshot(syntheticSnapshot({ event, eventAwards: [event] }))).not.toThrow();
        expect(JSON.stringify(event)).toBe(before);
      }
    }
  });
  it.each(invalidUrls)('rejects invalid present contract URL case %# without including incoming values', value => {
    for (const published of [false, true]) {
      const event = { ...syntheticEvent({ entries: [] }), detailsUrl: value };
      const snapshot = { ...syntheticSnapshot(), ...(published ? { eventAwards: [event] } : { event }) };
      expect(() => assertPublicSnapshot(snapshot)).toThrow(/^Invalid event details URL\.$/);
    }
  });
});

describe('Event-only More Details button', () => {
  it('top-aligns the shared eligibility/button row so a taller button cannot enlarge the preceding text gap', () => {
    const css = readFileSync(new URL('../event.css', import.meta.url), 'utf8');
    const summary = css.match(/\.event-summary\s*\{([^}]+)\}/)?.[1];
    expect(summary).toMatch(/align-items:\s*flex-start\s*;/);
    expect(summary).not.toMatch(/align-items:\s*center\s*;/);
  });
  it.each(['upcoming', 'live', 'closed'] as const)('renders a safe anchor after three preserved details in DOM order, alongside Eligibility in the %s Event box', state => {
    const event = syntheticEvent({ detailsUrl: ` ${detailsUrl} ` });
    const nowMs = state === 'upcoming' ? event.startMs - 1 : state === 'closed' ? event.endMs + 1 : event.startMs;
    const html = renderToStaticMarkup(<EventView event={event} onAwards={() => {}} nowMs={nowMs} />);
    const card = html.match(/<section class="event-summary"[^>]*>(.*?)<\/section>/s)?.[1];
    expect(card).toBeDefined();
    expect(card!.match(/<p /g)).toHaveLength(3);
    expect(card).toContain(`<a class="event-details-link no-print" href="${detailsUrl}" target="_blank" rel="noopener noreferrer">More Details<svg`);
    expect(card).toMatch(/<p class="event-detail event-detail-eligibility">.*?<strong>Eligibility:<\/strong> S1 - S6<\/span><\/p><a class="event-details-link no-print"/s);
    expect(card!.indexOf('event-details-link')).toBeGreaterThan(card!.lastIndexOf('</p>'));
    expect(card).toMatch(/<\/svg><\/a>$/);
    expect(stripTags(card!)).toBe('Competition period: 20 Dec 2026-2 Jan 2027Awards: $50 book coupon (3 Winners)Eligibility: S1 - S6More Details');
    expect(html.match(/More Details/g)).toHaveLength(1);
    expect(html.indexOf('event-details-link')).toBeLessThan(html.indexOf('event-ranking-priority'));
  });
  it.each([
    [[1, 3, 5], 'S1, S3, S5'],
    [[1, 2, 4, 6], 'S1 - S2, S4, S6'],
    [[1, 3, 4, 6], 'S1, S3 - S4, S6'],
  ] as const)('preserves non-consecutive eligibility %j and long awards for natural wrapping', (forms, label) => {
    const prize = 'A deliberately long synthetic prize name for safe narrow-screen wrapping';
    const event = syntheticEvent({ detailsUrl, eligibleForms: [...forms], prize });
    const before = JSON.stringify(event);
    const html = renderToStaticMarkup(<EventSummary event={event} showDetailsLink />);
    const card = html.match(/<section class="event-summary"[^>]*>(.*?)<\/section>/s)?.[1];
    expect(card!.match(/<p /g)).toHaveLength(3);
    expect(stripTags(card!)).toBe(`Competition period: 20 Dec 2026-2 Jan 2027Awards: ${prize} (3 Winners)Eligibility: ${label}More Details`);
    expect(card).toContain('<p class="event-detail event-detail-eligibility">');
    expect(card).toContain(`href="${detailsUrl}" target="_blank" rel="noopener noreferrer"`);
    expect(JSON.stringify(event)).toBe(before);
  });
  it.each([null, ...invalidUrls])('hides absent/unsafe prop case %# and preserves the original three detail lines', value => {
    const event = { ...syntheticEvent(), detailsUrl: value } as Parameters<typeof EventView>[0]['event'];
    const html = renderToStaticMarkup(<EventView event={event} onAwards={() => {}} nowMs={syntheticEvent().startMs} />);
    const card = html.match(/<section class="event-summary"[^>]*>(.*?)<\/section>/s)?.[1];
    expect(card!.match(/<p /g)).toHaveLength(3);
    expect(card).not.toContain('<a');
    expect(html).not.toContain('More Details');
  });
  it('does not render on regular leaderboard views or published Awards and requires explicit shared-caller opt-in', () => {
    const event = syntheticEvent({ detailsUrl, entries: [] });
    const snapshot = syntheticSnapshot({ event, eventAwards: [event] });
    expect(renderToStaticMarkup(<LeaderboardPage snapshot={snapshot} onAwards={() => {}} />)).not.toContain('More Details');
    expect(renderToStaticMarkup(<AwardsPage snapshot={snapshot} onHome={() => {}} />)).not.toContain('More Details');
    expect(renderToStaticMarkup(<EventSummary event={event} />)).not.toContain('More Details');
    expect(renderToStaticMarkup(<EventSummary event={event} showDetailsLink />)).toContain('More Details');
  });
  it('changes only ranking-priority captions, preserves criteria order/identifiers, authoritative ranking and table headings', () => {
    const criteria = ['allAttempted', 'daysWithExerciseDone', 'firstAttempted'] as const;
    const event = syntheticEvent({ detailsUrl, criteria: [...criteria] });
    const before = JSON.stringify(event);
    const html = renderToStaticMarkup(<EventView event={event} onAwards={() => {}} nowMs={event.startMs} />);
    expect(html).toContain('<ol class="event-priorities"><li>All Attempted Words</li><li>Days with Exercise Done</li><li>First Attempted Words</li></ol>');
    expect(Object.keys(EVENT_CRITERIA)).toEqual(['daysWithExerciseDone', 'firstAttempted', 'allAttempted']);
    expect(html).toContain('>First Attempted</th>');
    expect(html).toContain('>All Attempted</th>');
    expect(html).not.toContain('>First Attempted Words</th>');
    expect(html).not.toContain('>All Attempted Words</th>');
    expect(eventDisplayEntries(event).map(row => row.rank)).toEqual([1, 2, 3, 3, 5, 6, 7, 8, 9, 10]);
    expect(JSON.stringify(event)).toBe(before);
  });
});
