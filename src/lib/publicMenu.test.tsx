import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AwardsPage } from '../AwardsPage';
import { LeaderboardPage } from '../LeaderboardPage';
import type { PublicSiteSnapshot } from '../types';
import { syntheticEvent, syntheticSnapshot } from './event-fixtures';
import { publicViewHref } from './route';

// Render the real pages, but inspect only navigation. All records are synthetic;
// importing App would import the ignored public snapshot and is deliberately avoided.
function fixture(forms: number[], extra: Partial<PublicSiteSnapshot> = {}) {
  return syntheticSnapshot({
    leaderboard: {
      meta: { availableBoards: [...forms.map(form => `monthly-${form}`), 'annual', 'wordsmith'], s6Visible: forms.includes(6), lastUpdated: null },
      boards: [],
    },
    ...extra,
  });
}
function menu(html: string) {
  const nav = html.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/)?.[0];
  expect(nav, 'The real page must render a navigation landmark').toBeDefined();
  return nav!;
}
function controls(nav: string) {
  return [...nav.matchAll(/<(a|button|span)\b([^>]*\bclass="[^"]*\bpublic-menu-button\b[^"]*"[^>]*)>([\s\S]*?)<\/\1>/g)]
    .map(([, tag, attributes, content]) => ({ tag, attributes, label: content.replace(/<[^>]*>/g, '').trim() }));
}
function separators(nav: string) {
  return [...nav.matchAll(/<span\b[^>]*\brole="separator"[^>]*><\/span>/g)].map(match => match[0]);
}
function leaderboard(forms: number[], extra: Partial<PublicSiteSnapshot> = {}, eventActive = false) {
  return menu(renderToStaticMarkup(<LeaderboardPage snapshot={fixture(forms, extra)} onAwards={() => {}} eventActive={eventActive} nowMs={syntheticEvent().startMs} />));
}
function awards(extra: Partial<PublicSiteSnapshot> = {}) {
  return menu(renderToStaticMarkup(<AwardsPage snapshot={fixture([1, 2, 3, 4, 5], extra)} onHome={() => {}} />));
}
function compact(nav: string) {
  expect(nav).toContain('public-menu-items flex items-center gap-1 overflow-x-auto py-3');
  expect(nav).not.toMatch(/\b(?:gap-2|mx-2|px-3\.5|py-1\.5)\b/);
  for (const control of controls(nav)) {
    expect(control.attributes).toContain('shrink-0');
    expect(control.attributes).toContain('rounded-full');
  }
  for (const separator of separators(nav)) {
    expect(separator).toContain('aria-orientation="vertical"');
    expect(separator).toContain('public-menu-separator mx-0.5 h-5 w-px shrink-0 bg-border');
  }
}

describe('compact rendered leaderboard menu', () => {
  it.each([
    [[1, 2, 3, 4, 5, 6], ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']],
    [[5, 1, 3], ['S1', 'S3', 'S5']],
    [[1, 2, 3, 4, 5], ['S1', 'S2', 'S3', 'S4', 'S5']],
    [[], []],
  ] as const)('renders exactly the available monthly forms in the original order: %j', (forms, labels) => {
    const nav = leaderboard([...forms]);
    const buttons = controls(nav).filter(control => control.tag === 'button');
    expect(buttons.map(button => button.label)).toEqual([...labels, 'Top 20', 'Wordsmith']);
    expect(buttons.filter(button => button.attributes.includes('public-menu-circle')).map(button => button.label)).toEqual(labels);
    expect(controls(nav).filter(control => !/^S[1-6]$/.test(control.label)).every(control => !control.attributes.includes('public-menu-circle'))).toBe(true);
    compact(nav);
  });

  it('keeps all original selector labels, the initial S1 selection and exact Awards route', () => {
    const nav = leaderboard([1, 2, 3, 4, 5, 6]);
    const items = controls(nav);
    expect(items.map(item => item.label)).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'Top 20', 'Wordsmith', 'Awards']);
    expect(items.filter(item => item.attributes.includes('aria-pressed="true"')).map(item => item.label)).toEqual(['S1']);
    for (const button of items.filter(item => item.tag === 'button')) {
      expect(button.attributes).toContain('type="button"');
      expect(button.attributes).toContain(`aria-pressed="${button.label === 'S1'}"`);
    }
    expect(items.at(-1)?.attributes).toContain(`href="${publicViewHref('awards', import.meta.env.BASE_URL)}"`);
    expect(nav).toContain('hidden shrink-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:inline">Monthly</span>');
  });

  it.each([false, true])('puts enabled Event first, followed by its semantic separator; Event active=%s', eventActive => {
    const nav = leaderboard([1, 3, 6], { event: syntheticEvent() }, eventActive);
    const items = controls(nav);
    expect(items.map(item => item.label)).toEqual(['Event', 'S1', 'S3', 'S6', 'Top 20', 'Wordsmith', 'Awards']);
    expect(items[0].attributes).toContain(`href="${publicViewHref('event', import.meta.env.BASE_URL)}"`);
    expect(items[0].attributes.includes('aria-current="page"')).toBe(eventActive);
    expect(items[0].attributes.includes('event-menu-active')).toBe(eventActive);
    expect(items.filter(item => item.attributes.includes('aria-pressed="true"')).map(item => item.label)).toEqual(eventActive ? [] : ['S1']);
    expect(nav).toMatch(/Event<\/a><span[^>]*role="separator"[^>]*data-event-separator="true"[^>]*><\/span><span[^>]*>Monthly<\/span>/);
    expect(separators(nav)).toHaveLength(3);
    expect(nav.match(/data-event-separator="true"/g)).toHaveLength(1);
    compact(nav);
  });

  it.each([{}, { event: null }, { event: null, eventAwards: [syntheticEvent()] }])('omits disabled/legacy Event and only its separator: case %#', extra => {
    const nav = leaderboard([1, 2, 3, 4, 5], extra);
    expect(controls(nav).map(item => item.label)).toEqual(['S1', 'S2', 'S3', 'S4', 'S5', 'Top 20', 'Wordsmith', 'Awards']);
    expect(nav).not.toContain('event-menu-link');
    expect(nav).not.toContain('data-event-separator');
    expect(nav).not.toContain('aria-current');
    expect(separators(nav)).toHaveLength(2);
    compact(nav);
  });
});

describe('compact rendered Awards menu', () => {
  it.each<[Partial<PublicSiteSnapshot>, string[]]>([
    [{ event: syntheticEvent() }, ['Event', 'Leaderboards', 'Awards']],
    [{}, ['Leaderboards', 'Awards']],
    [{ event: null }, ['Leaderboards', 'Awards']],
    [{ event: null, eventAwards: [syntheticEvent()] }, ['Leaderboards', 'Awards']],
  ])('uses Event → Leaderboards → current Awards, with legacy fallback: case %#', (extra, labels) => {
    const nav = awards(extra);
    const items = controls(nav);
    expect(items.map(item => item.label)).toEqual(labels);
    expect(items.filter(item => item.attributes.includes('aria-current="page"')).map(item => [item.tag, item.label])).toEqual([['span', 'Awards']]);
    expect(nav.match(/aria-current="page"/g)).toHaveLength(1);
    expect(items.find(item => item.label === 'Leaderboards')?.attributes).toContain(`href="${publicViewHref('leaderboards', import.meta.env.BASE_URL)}"`);
    if ('event' in extra && extra.event) expect(items[0].attributes).toContain(`href="${publicViewHref('event', import.meta.env.BASE_URL)}"`);
    expect(items.every(item => !item.attributes.includes('public-menu-circle'))).toBe(true);
    expect(separators(nav)).toHaveLength(0);
    compact(nav);
  });

  it('labels both navigation landmarks and excludes all public menus from printing', () => {
    for (const [nav, label] of [[leaderboard([1, 2, 3]), 'Leaderboard menu'], [leaderboard([1], { event: syntheticEvent() }, true), 'Leaderboard menu'], [awards({ event: syntheticEvent() }), 'Awards menu']] as const) {
      expect(nav).toContain(`aria-label="${label}"`);
      expect(nav).toMatch(/^<nav\b[^>]*class="no-print /);
    }
  });
});
