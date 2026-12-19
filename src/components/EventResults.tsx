import { useRef } from 'react';
import { Award, CalendarRange, Check, ChevronDown, ExternalLink, Gift, ListOrdered, Trophy } from 'lucide-react';
import type { EventEntry, PublicEvent } from '../types';
import { EVENT_CRITERIA, eventAwardsLabel, eventEligibilityLabel, eventPeriodLabel } from '../lib/event';
import { formatHkt } from '../lib/brand';
import { safeEventDetailsUrl } from '../lib/publicSnapshotContract.mjs';
import { useBalancedEventTable } from '../lib/eventTableLayout';

export function EventSummary({ event, showDetailsLink = false }: { event: PublicEvent; showDetailsLink?: boolean }) {
  const detailsUrl = showDetailsLink ? safeEventDetailsUrl(event.detailsUrl) : null;
  return <>
    <section className="event-summary" aria-label="Event competition details">
      <p className="event-detail event-detail-period"><CalendarRange aria-hidden="true" /><span><strong>Competition period:</strong> {eventPeriodLabel(event)}</span></p>
      <p className="event-detail"><Gift aria-hidden="true" /><span><strong>Awards:</strong> {eventAwardsLabel(event)}</span></p>
      <p className="event-detail event-detail-eligibility"><Award aria-hidden="true" /><span><strong>Eligibility:</strong> {eventEligibilityLabel(event)}</span></p>
      {detailsUrl && <a className="event-details-link no-print" href={detailsUrl} target="_blank" rel="noopener noreferrer">More Details<ExternalLink aria-hidden="true" /></a>}
    </section>
    <details className="event-ranking-priority no-print">
      <summary><ListOrdered aria-hidden="true" /><span>Ranking priority</span><ChevronDown aria-hidden="true" className="event-disclosure-chevron" /></summary>
      <ol className="event-priorities">{event.criteria.map(criterion => <li key={criterion}>{EVENT_CRITERIA[criterion]}</li>)}</ol>
    </details>
  </>;
}

export function EventRankingTable({ event, entries, published = false }: { event: PublicEvent; entries: EventEntry[]; published?: boolean }) {
  const tableRef = useRef<HTMLTableElement>(null);
  useBalancedEventTable(tableRef, entries, published);
  const captionId = published ? 'event-award-caption' : 'event-ranking-caption';
  const updatedId = 'event-ranking-updated';
  const caption = published ? 'Official published winners — full names and all winning ties.' : entries.length > 10 ? 'All provisional winning ties are shown (more than 10 students).' : null;
  const describedBy = [caption ? captionId : null, !published ? updatedId : null].filter(Boolean).join(' ');
  return <div className="event-results mt-5">
    {caption && <p id={captionId} className="mb-2 text-sm text-muted-foreground">{caption}</p>}
    {!published && <p id={updatedId} className="mb-2 text-xs text-muted-foreground">Last updated: {event.updatedAt === null ? 'Not updated yet' : <time dateTime={new Date(event.updatedAt).toISOString()}>{formatHkt(event.updatedAt)} HKT</time>}</p>}
    {!entries.length ? <div className="rounded-2xl border border-dashed border-brand/50 bg-card p-8 text-center"><Trophy aria-hidden="true" className="mx-auto mb-2 h-8 w-8 text-brand-strong" /><p className="font-semibold">{published ? 'No eligible winners for this event.' : 'Your next practice could put you on the board.'}</p><p className="mt-1 text-sm text-muted-foreground">{published ? 'The published result contains no winning entries.' : 'Rankings will appear after eligible activity is recorded and the next update is ready.'}</p></div> : <div className="event-table-frame overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <table ref={tableRef} className="event-table w-full border-collapse text-sm" aria-describedby={describedBy}>
        <thead><tr><th scope="col">Rank</th><th scope="col">Student</th><th scope="col">Days with Exercise Done</th><th scope="col">First Attempted</th><th scope="col">All Attempted</th></tr></thead>
        <tbody>{entries.map((entry, index) => {
          const winning = entry.rank <= event.winningPlaces;
          const group = typeof entry.group === 'string' ? entry.group.trim() : '';
          return <tr key={`${entry.rank}-${index}`} className={winning ? 'event-winning' : undefined}>
            <td><span className="event-rank">{entry.rank}</span></td>
            <td><span className="event-student"><strong>{entry.eName || '—'}</strong><span lang="zh-Hant">{entry.cName || '—'}</span><span className="event-class">{entry.class || '—'}{group && <><span aria-hidden="true"> · </span><span className="event-group"><span className="sr-only">Group: </span>{group}</span></>}</span>{winning && <span className="event-winning-label">{published ? <Check aria-hidden="true" /> : <Trophy aria-hidden="true" />}{published ? 'Winner' : 'Provisional winner'}</span>}</span></td>
            <td data-label="Days with Exercise Done"><span className="event-metric-label" aria-hidden="true">Days with Exercise Done</span><span className="event-metric-value">{entry.daysWithExerciseDone.toLocaleString('en-GB')}</span></td>
            <td data-label="First Attempted"><span className="event-metric-label" aria-hidden="true">First Attempted</span><span className="event-metric-value">{entry.firstAttempted.toLocaleString('en-GB')}</span></td>
            <td data-label="All Attempted"><span className="event-metric-label" aria-hidden="true">All Attempted</span><span className="event-metric-value">{entry.allAttempted.toLocaleString('en-GB')}</span></td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
    {published && <p className="print-lastupdated mt-4 text-right text-xs text-muted-foreground">Last updated: {formatHkt(event.updatedAt)} HKT</p>}
  </div>;
}
