import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AwardsPage } from '../AwardsPage';
import { formatCompetitionPeriod } from './brand';
import { hkt, syntheticEvent, syntheticPeriod, syntheticSnapshot } from './event-fixtures';

describe('compact competition dates in Hong Kong time', () => {
  it.each([
    ['2026-12-18', '2026-12-31', '18-31 Dec 2026'],
    ['2026-12-18', '2026-12-18', '18 Dec 2026'],
    ['2026-11-01', '2026-11-30', '1-30 Nov 2026'],
    ['2026-07-01', '2026-08-31', '1 Jul-31 Aug 2026'],
    ['2026-12-20', '2027-01-02', '20 Dec 2026-2 Jan 2027'],
    ['2025-09-01', '2026-08-31', '1 Sep 2025-31 Aug 2026'],
    ['2028-02-28', '2028-02-29', '28-29 Feb 2028'],
  ])('formats %s to %s without repeating unnecessary months', (start, end, expected) => {
    const startMs = hkt(`${start}T00:00:00`);
    const endMs = hkt(`${end}T23:59:59`);
    expect(formatCompetitionPeriod(startMs, endMs)).toBe(expected);
    for (const type of ['monthly', 'annual', 's6final'] as const) {
      const period = syntheticPeriod('Original stored label', endMs, '2026-27', { startMs, type });
      const before = JSON.stringify(period);
      const html = renderToStaticMarkup(<AwardsPage snapshot={syntheticSnapshot({ awards: {
        periods: [period], winnersByPeriod: { [period.periodKey]: [{
          awardType: type === 'monthly' ? 'vocab' : 'annual', formScope: type === 's6final' ? '6' : '1',
          winners: [], status: 'success', message: null, generatedAt: null,
        }] },
      } })} onHome={() => {}} />);
      expect(html).toContain(expected);
      expect(html).toContain('Competition Period:');
      expect(JSON.stringify(period)).toBe(before);
      expect(html).not.toContain('December 2026');
    }
    const event = syntheticEvent({ startMs, endMs });
    const eventHtml = renderToStaticMarkup(<AwardsPage snapshot={syntheticSnapshot({ eventAwards: [event] })} onHome={() => {}} />);
    expect(eventHtml).toContain(expected);
  });
  it('uses the HKT day rather than the UTC date at midnight and never adds a time', () => {
    const result = formatCompetitionPeriod(Date.parse('2026-12-17T16:00:00Z'), Date.parse('2026-12-31T15:59:59Z'));
    expect(result).toBe('18-31 Dec 2026');
    expect(result).not.toMatch(/HKT|00:00|23:59/);
  });
});
