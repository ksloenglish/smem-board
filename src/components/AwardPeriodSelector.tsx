import { Archive, CalendarRange, ChevronDown } from 'lucide-react';
import type { AwardPeriodDTO } from '../types';
import type { groupAwardPeriods } from '../lib/awardPeriodArchive';
import { cn } from '../lib/utils';

type Props = {
  periods: ReturnType<typeof groupAwardPeriods>;
  active: AwardPeriodDTO;
  onSelect: (key: string) => void;
};

export function AwardPeriodSelector({ periods, active, onSelect }: Props) {
  const { recent, archive } = periods;
  const archivedSelection = !recent.some(period => period.periodKey === active.periodKey);

  function periodButton(period: AwardPeriodDTO) {
    const selected = period.periodKey === active.periodKey;
    return <button key={period.periodKey} type="button" aria-pressed={selected} onClick={() => onSelect(period.periodKey)} className={cn(
      'max-w-full rounded-full px-3.5 py-1.5 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-brand-strong',
      selected ? 'bg-brand-strong text-white shadow-sm' : 'bg-card text-muted-foreground ring-1 ring-border hover:bg-accent hover:text-foreground'
    )}>{period.label}</button>;
  }

  return <div className="no-print mb-6 space-y-3">
    <section aria-labelledby="recent-award-periods">
      <h3 id="recent-award-periods" className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <CalendarRange aria-hidden="true" className="h-4 w-4 text-brand-strong" />Latest award periods
      </h3>
      <div className="flex flex-wrap gap-2">{recent.map(periodButton)}</div>
    </section>
    {archive.length > 0 && <details className="group rounded-xl border border-border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-brand-strong [&::-webkit-details-marker]:hidden">
        <Archive aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-strong" />
        <span className="min-w-0 flex-1"><span className="font-semibold text-foreground">Awards archive</span><span className="ml-2 inline-block text-xs text-muted-foreground">{archivedSelection ? `Selected: ${active.label}` : 'Earlier results by school year'}</span></span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-strong group-open:rotate-180" />
      </summary>
      <div className="space-y-4 border-t border-border px-3.5 py-3.5">{archive.map(([year, records]) => (
        <section key={year} aria-label={`School year ${year}`}>
          <h4 className="mb-2 text-sm font-bold text-brand-deep">{year}</h4>
          <div className="flex flex-wrap gap-2">{records.map(periodButton)}</div>
        </section>
      ))}</div>
    </details>}
  </div>;
}
