import type { SelectableAwardPeriod } from '../types';

/** Order by competition end, not publication date. Keep the feed's existing order for equal end dates. */
export function groupAwardPeriods<T extends SelectableAwardPeriod>(periods: readonly T[]) {
  const published = periods.filter(period => period.published).sort((a, b) => b.endMs - a.endMs);
  const recent = published.slice(0, 3);
  const byYear = new Map<string, T[]>();
  for (const period of published.slice(3)) {
    const group = byYear.get(period.schoolYear);
    if (group) group.push(period);
    else byYear.set(period.schoolYear, [period]);
  }
  const archive = [...byYear].sort(([a], [b]) => b.localeCompare(a, 'en', { numeric: true }));
  return { published, recent, archive };
}
