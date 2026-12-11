import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AwardsArchive } from '../components/AwardPeriodSelector';
import { AwardsPage } from '../AwardsPage';
import type { AwardPeriodDTO } from '../types';
import { groupAwardPeriods } from './awardPeriodArchive';
import { awardPeriodButtonLabel } from './awardPeriodButtonLabel';

function period(key: string, endMs: number, year = '2026-27', extra: Partial<AwardPeriodDTO> = {}): AwardPeriodDTO {
  return { periodKey: key, type: 'monthly', label: key, schoolYear: year, startMs: endMs-1, endMs, annualStartMs: null, minDays: 0, minFirstAttempted: 0, prizeText: null, published: true, showS6: false, hasGeneratedResults: true, latestGeneratedAt: null, ...extra };
}
const keys = (items: AwardPeriodDTO[]) => items.map(p => p.periodKey);
const rows = [period('Oct', 5), period('Annual', 2, '2025-26', {type:'annual'}), period('Dec', 7), period('June', 1, '2025-26'), period('Sep', 4), period('Nov', 6), period('Jul–Aug', 2, '2025-26'), period('Draft', 8, '2026-27', {published:false}), period('S6 final', 0, '2025-26', {type:'s6final'})];
function selector(input = rows, selected = 'Dec') {
  const layout = groupAwardPeriods(input);
  return renderToStaticMarkup(<AwardsArchive periods={layout} active={layout.published.find(p=>p.periodKey===selected)!} onSelect={()=>{}} />);
}

describe('public awards archive', () => {
  it('places the archive after the selected results and before the footer, not beside the recent periods', () => {
    const html=renderToStaticMarkup(<AwardsPage snapshot={{version:1,generatedAt:0,leaderboard:{meta:{availableBoards:[],s6Visible:false,lastUpdated:null},boards:[]},awards:{periods:rows,winnersByPeriod:{}}}} onHome={()=>{}} />);
    const positions=['Latest award periods','Results: Dec','Awards archive','</main>','<footer'].map(text=>html.indexOf(text));
    expect(positions.every(index=>index>=0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a,b)=>a-b));
  });
  it('splits the three latest published periods globally and retains every other period once', () => {
    const before = keys(rows);
    const { recent, archive, published } = groupAwardPeriods(rows);
    expect(keys(recent)).toEqual(['Dec','Nov','Oct']);
    expect(archive.map(([year, list]) => [year, keys(list)])).toEqual([['2026-27',['Sep']],['2025-26',['Annual','Jul–Aug','June','S6 final']]]);
    expect(keys(rows)).toEqual(before);
    expect(new Set([...keys(recent),...archive.flatMap(([,p])=>keys(p))]).size).toBe(published.length);
    expect(keys(published)).not.toContain('Draft');
  });
  it('preserves the existing source order for periods sharing an end date at the three-item cutoff', () => {
    const list=[period('newest',4),period('next',3),period('annual',2),period('summer',2)];
    expect(keys(groupAwardPeriods(list).recent)).toEqual(['newest','next','annual']);
    expect(keys(groupAwardPeriods(list).archive[0][1])).toEqual(['summer']);
  });
  it('does not show an empty archive for zero to three published periods', () => {
    for (const n of [0,1,2,3]) {
      const input=rows.filter(p=>p.published).slice(0,n);
      const groups=groupAwardPeriods(input);
      expect(groups.recent).toHaveLength(n); expect(groups.archive).toHaveLength(0);
      if(n) expect(selector(input,input[0].periodKey)).not.toContain('<details');
    }
  });
  it('renders the archive closed, grouped by year and excluded from print; labels the current archived selection', () => {
    const html=selector(rows,'Sep');
    expect(html).toContain('Awards archive'); expect(html).toContain('no-print');
    expect(html).not.toMatch(/<details[^>]*\sopen(?:\s|=|>)/);
    expect(html).toContain('School year 2026-27'); expect(html).toContain('School year 2025-26');
    expect(html).toContain('Selected: Sep'); expect(html).not.toContain('Draft');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
});

describe('compact award period buttons', () => {
  it.each([
    ['2026-11-01','2026-11-30','Nov 26'], ['2026-10-01','2026-10-31','Oct 26'],
    ['2026-09-01','2026-09-30','Sep 26'], ['2027-01-01','2027-01-31','Jan 27'],
    ['2026-07-01','2026-08-31','1 Jul - 31 Aug 26'],
  ])('formats HKT dates %s to %s as %s', (start,end,expected) => {
    const input=period('Full original label',Date.parse(`${end}T23:59:59+08:00`),'2026-27',{startMs:Date.parse(`${start}T00:00:00+08:00`)});
    expect(awardPeriodButtonLabel(input)).toBe(expected);
  });
  it('shortens the annual school year but does not rename S6 Finalisation', () => {
    expect(awardPeriodButtonLabel(period('Annual Awards 2025-26',2,'2025-26',{type:'annual'}))).toBe('Annual Awards 25-26');
    expect(awardPeriodButtonLabel(period('S6 Finalisation',2,'2025-26',{type:'s6final'}))).toBe('S6 Finalisation');
  });
});
