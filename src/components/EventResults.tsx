import { Award, CalendarRange, Check, Gift, ListOrdered, Trophy } from 'lucide-react';
import type { EventEntry, PublicEvent } from '../types';
import { EVENT_CRITERIA, eventPeriodLabel } from '../lib/event';
import { formatHkt } from '../lib/brand';

export function EventSummary({ event, published = false }: { event: PublicEvent; published?: boolean }) {
  return <section className="event-summary rounded-2xl border border-amber-300/70 bg-amber-50/80 p-4 sm:p-5" aria-label="Event award and ranking criteria">
    <p className="flex items-start gap-2 text-sm font-semibold text-brand-deep"><CalendarRange aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /><span>Competition period: {eventPeriodLabel(event)}</span></p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <p className="flex items-start gap-2"><Gift aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-brand-strong" /><span><span className="block text-xs font-semibold uppercase tracking-wide text-brand-deep">Award</span><strong className="text-lg text-brand-deep">{event.prize}</strong></span></p>
      <p className="flex items-start gap-2"><Award aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-brand-strong" /><span><strong className="block text-brand-deep">Top {event.winningPlaces} — including all ties</strong><span className="text-sm text-foreground">School-wide • All forms compete together</span></span></p>
    </div>
    <div className="mt-4 border-t border-amber-200 pt-3">
      <p className="flex items-center gap-2 text-sm font-bold text-brand-deep"><ListOrdered aria-hidden="true" className="h-4 w-4" />Ranking priority — highest first</p>
      <ol className="event-priorities mt-2 flex flex-wrap gap-2">{event.criteria.map((criterion, index) => <li key={criterion} className="rounded-lg border border-amber-200 bg-white/80 px-2.5 py-1.5 text-sm"><strong className="mr-1.5 text-brand-deep">{index + 1}.</strong>{EVENT_CRITERIA[criterion]}</li>)}</ol>
      {published && <p className="mt-2 text-xs text-muted-foreground">Days with Exercise Done and First Attempted count activity during the event period. All Attempted is a cumulative lifetime total since first using SolidMemory, not only this event.</p>}
    </div>
    <p className="mt-3 text-sm font-medium text-brand-deep">{published ? 'Official published winners. Ties at the winning cutoff are included.' : 'All rankings and highlighted winning positions are provisional until results are published in Awards.'}</p>
  </section>;
}

export function EventRankingTable({ event, entries, published = false }: { event: PublicEvent; entries: EventEntry[]; published?: boolean }) {
  const captionId = published ? 'event-award-caption' : 'event-ranking-caption';
  return <div className="event-results mt-5">
    <p id={captionId} className="mb-2 text-sm text-muted-foreground">{published ? 'Published event winners — full names and all winning ties.' : entries.length > 10 ? 'All provisional winning ties are shown (more than 10 students).' : 'Leading 10 students, or all available if fewer. Highlighted positions are provisional.'}</p>
    {!entries.length ? <div className="rounded-2xl border border-dashed border-brand/50 bg-card p-8 text-center"><Trophy aria-hidden="true" className="mx-auto mb-2 h-8 w-8 text-brand-strong" /><p className="font-semibold">{published ? 'No eligible winners for this event.' : 'Your next practice could put you on the board.'}</p><p className="mt-1 text-sm text-muted-foreground">{published ? 'The published result contains no winning entries.' : 'Rankings will appear after eligible activity is recorded and the next update is ready.'}</p></div> : <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <table className="event-table w-full border-collapse text-sm" aria-describedby={captionId}>
        <thead><tr><th scope="col">Rank</th><th scope="col">Student</th><th scope="col">Days with Exercise Done</th><th scope="col">First Attempted</th><th scope="col">All Attempted</th></tr></thead>
        <tbody>{entries.map((entry, index) => {
          const winning = entry.rank <= event.winningPlaces;
          return <tr key={`${entry.rank}-${index}`} className={winning ? 'event-winning' : undefined}>
            <td><span className="event-rank">{entry.rank}</span></td>
            <td><span className="event-student"><strong>{entry.eName || '—'}</strong><span lang="zh-Hant">{entry.cName || '—'}</span><span className="event-class">{entry.class || '—'}</span>{winning && <span className="event-winning-label">{published ? <Check aria-hidden="true" /> : <Trophy aria-hidden="true" />}{published ? 'Winner' : 'Provisional winner'}</span>}</span></td>
            <td data-label="Days with Exercise Done">{entry.daysWithExerciseDone.toLocaleString('en-GB')}</td><td data-label="First Attempted">{entry.firstAttempted.toLocaleString('en-GB')}</td><td data-label="All Attempted">{entry.allAttempted.toLocaleString('en-GB')}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    <p className="print-lastupdated mt-4 text-right text-xs text-muted-foreground">Last updated: {formatHkt(event.updatedAt)} HKT</p>
  </div>;
}
