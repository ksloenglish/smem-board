import type { AwardPeriodDTO, EventEntry, PublicEvent, PublicSiteSnapshot } from '../types';
export const hkt = (value: string) => Date.parse(`${value}+08:00`);
export function eventEntry(rank: number, index = rank): EventEntry {
  return { rank, class: `S${index % 6 + 1}A`, eName: `Synthetic Student ${index}`, cName: `測試學生${index}`, daysWithExerciseDone: 12, firstAttempted: 123, allAttempted: 12345 };
}
export function syntheticEvent(extra: Partial<PublicEvent> = {}): PublicEvent {
  return { key: 'synthetic-challenge', title: 'Synthetic Winter Word Challenge', startMs: hkt('2026-12-20T00:00:00'), endMs: hkt('2027-01-02T23:59:59'), prize: '$50 book coupon', winningPlaces: 3, criteria: ['daysWithExerciseDone', 'firstAttempted', 'allAttempted'], updatedAt: hkt('2026-12-23T20:00:00'), entries: Array.from({ length: 14 }, (_, index) => eventEntry(index < 2 ? index + 1 : index < 4 ? 3 : index + 1, index + 1)), schoolYear: '2026-27', ...extra };
}
export function syntheticPeriod(key: string, endMs: number, schoolYear = '2026-27', extra: Partial<AwardPeriodDTO> = {}): AwardPeriodDTO {
  return { periodKey: key, type: 'monthly', label: key, schoolYear, startMs: endMs - 86_400_000, endMs, annualStartMs: null, minDays: 0, minFirstAttempted: 0, prizeText: '$50 book coupon', published: true, showS6: false, hasGeneratedResults: true, latestGeneratedAt: null, ...extra };
}
export function syntheticSnapshot(extra: Partial<PublicSiteSnapshot> = {}): PublicSiteSnapshot {
  return { version: 1, generatedAt: 0, leaderboard: { meta: { availableBoards: ['monthly-1', 'annual', 'wordsmith'], s6Visible: false, lastUpdated: null }, boards: [] }, awards: { periods: [], winnersByPeriod: {} }, ...extra };
}
