import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LeaderboardPage } from '../LeaderboardPage';
import { LeaderboardTable } from '../components/LeaderboardTable';
import type { LeaderboardDTO, PublicSiteSnapshot } from '../types';

const caption = 'Arrows show the change since the previous leaderboard update (08:00 or 20:00 HKT).';
const board: LeaderboardDTO = {
  boardKey: 'annual', kind: 'annual', form: null, title: 'K S Lo Top 20 Leaderboard',
  period: null, reportTime: null, fetchedAt: null,
  entries: [{ rank: 1, class: '', group: '', eName: '', cName: '', classNo: '',
    exerciseDone: 1, daysWithExerciseDone: 1, firstAttempted: 1, allAttempted: 1,
    retentionRate: '', rankChange: 0 }],
};
const snapshot: PublicSiteSnapshot = { version: 1, generatedAt: 0,
  leaderboard: { meta: { availableBoards: ['monthly-1', 'annual'], s6Visible: false, lastUpdated: null }, boards: [board] },
  awards: { periods: [], winnersByPeriod: {} } };

describe('annual leaderboard copy', () => {
  it('uses the short navigation label', () => {
    const html = renderToStaticMarkup(<LeaderboardPage snapshot={snapshot} onAwards={() => {}} />);
    expect(html).toContain('>Top 20</button>');
    expect(html).not.toContain('>K S Lo Top 20</button>');
  });
  it('describes the annual table above it but leaves monthly tables unchanged', () => {
    const annual = renderToStaticMarkup(<LeaderboardTable board={board} />);
    expect(annual).toContain(caption);
    expect(annual.indexOf(caption)).toBeLessThan(annual.indexOf('<table'));
    expect(annual).toContain('aria-describedby="annual-rank-movement"');
    const monthly = renderToStaticMarkup(<LeaderboardTable board={{...board, kind: 'monthly', boardKey: 'monthly-1'}} />);
    expect(monthly).not.toContain(caption);
    expect(monthly).not.toContain('annual-rank-movement');
  });
});
