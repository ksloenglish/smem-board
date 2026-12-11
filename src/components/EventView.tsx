import { useEffect, useState } from 'react';
import { ArrowRight, CalendarClock, Flag, Sparkles, Trophy } from 'lucide-react';
import type { PublicEvent } from '../types';
import { eventDisplayEntries, eventState } from '../lib/event';
import { publicViewHref } from '../lib/route';
import { formatHkt } from '../lib/brand';
import { EventRankingTable, EventSummary } from './EventResults';

const copy = {
  upcoming: { label: 'Coming soon', kicker: 'A new challenge is on the horizon', title: 'Get ready. Build your word power.', text: 'Your event activity counts from the starting time below. Keep practising and get ready to climb the school-wide leaderboard.' },
  live: { label: 'Live event', kicker: 'Every practice day counts', title: 'Bring your best. Rise together.', text: 'The challenge is on. Build your streak, grow your vocabulary and aim for a winning position.' },
  closed: { label: 'Event closed', kicker: 'The challenge has finished', title: 'Great effort. The next chapter is Awards.', text: 'The event period is over. These rankings remain provisional until the official winners are published in Awards.' },
};

export function EventView({ event, publication, onAwards, nowMs }: { event: PublicEvent | null | undefined; publication?: PublicEvent; onAwards: (eventKey?: string) => void; nowMs?: number }) {
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!event) return <section className="rounded-2xl border border-dashed border-brand/40 bg-card p-8 text-center"><Flag aria-hidden="true" className="mx-auto mb-3 h-9 w-9 text-brand-strong" /><h2 className="font-display text-2xl font-bold">No event is currently enabled</h2><p className="mt-2 text-muted-foreground">Choose a monthly board, Top 20 or Wordsmith above. Previously published event winners remain available in Awards.</p></section>;
  const state = eventState(event, nowMs ?? clock);
  const content = copy[state];
  return <div className="event-view" data-event-state={state}>
    <section className={`event-hero event-hero-${state}`} aria-labelledby="event-title">
      <div className="event-orbit" aria-hidden="true"><Trophy /></div>
      <div className="event-hero-copy">
        <div className="event-status"><span className="event-status-dot" />{content.label}<span className="event-schoolwide">School-wide</span></div>
        <p className="event-kicker">{content.kicker}</p>
        <h2 id="event-title" className="font-display">{event.title}</h2>
        <h3>{content.title}</h3>
        <p className="event-intro">{content.text}</p>
        <div className="event-hero-foot"><span><Sparkles aria-hidden="true" />Top {event.winningPlaces}, inclusive of ties</span><span><CalendarClock aria-hidden="true" />Updates around 08:00 &amp; 20:00 HKT</span></div>
      </div>
    </section>
    <div className="mt-5"><EventSummary event={event} /></div>
    {state === 'upcoming' && <p className="mt-3 text-right text-xs text-muted-foreground">Last updated: {formatHkt(event.updatedAt)} HKT</p>}
    {state === 'upcoming' ? <div className="mt-5 rounded-2xl border border-brand/25 bg-white p-6 text-center"><CalendarClock aria-hidden="true" className="mx-auto mb-2 h-7 w-7 text-brand-strong" /><h3 className="font-display text-lg font-bold text-brand-deep">The starting line is almost here</h3><p className="mt-1 text-sm text-muted-foreground">No event rankings are shown before the competition starts.</p></div> : <>
      {state === 'closed' && <a className="event-awards-link mt-5" href={`${publicViewHref('awards', import.meta.env.BASE_URL)}${publication ? `?event=${encodeURIComponent(publication.key)}` : ''}`} onClick={click => { if (click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return; click.preventDefault(); onAwards(publication?.key); }}>{publication ? 'View official published winners in Awards' : 'Check Awards for published results'}<ArrowRight aria-hidden="true" className="h-4 w-4" /></a>}
      <EventRankingTable event={event} entries={eventDisplayEntries(event)} />
    </>}
  </div>;
}
