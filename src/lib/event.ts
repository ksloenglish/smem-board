import type { EventCriterion, EventAwardPeriod, PublicEvent } from '../types';

export const EVENT_CRITERIA: Record<EventCriterion, string> = {
  daysWithExerciseDone: 'Days with Exercise Done',
  firstAttempted: 'First Attempted',
  allAttempted: 'All Attempted',
};
export type EventState = 'upcoming' | 'live' | 'closed';
export function eventState(event: PublicEvent, nowMs: number): EventState {
  return nowMs < event.startMs ? 'upcoming' : nowMs <= event.endMs ? 'live' : 'closed';
}
/** Rankings are authoritative: never recalculate ties from a truncated public feed. */
export function eventDisplayEntries(event: PublicEvent) {
  const ordered = [...event.entries].sort((a, b) => a.rank - b.rank);
  const winners = ordered.filter(entry => entry.rank <= event.winningPlaces);
  return winners.length > 10 ? winners : ordered.slice(0, 10);
}
export function eventAwardPeriodKey(key: string) { return `event:${key}`; }
export function eventAwardPeriod(event: PublicEvent): EventAwardPeriod {
  return { periodKey: eventAwardPeriodKey(event.key), type: 'event', label: event.title, schoolYear: event.schoolYear, startMs: event.startMs, endMs: event.endMs, published: true, event };
}
export function matchingPublishedEvent(event: PublicEvent | null | undefined, awards: readonly PublicEvent[] = []) {
  return event ? awards.find(award => award.key === event.key) : undefined;
}
export function eventPeriodLabel(event: PublicEvent) {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Hong_Kong', day: 'numeric', month: 'long', year: 'numeric' });
  return `${format.format(event.startMs)} – ${format.format(event.endMs)}`;
}

/** Only legacy omission defaults to all six; the snapshot contract rejects invalid present values. */
export function eventEligibleForms(event: PublicEvent): readonly number[] {
  return event.eligibleForms === undefined ? [1, 2, 3, 4, 5, 6] : event.eligibleForms;
}
export function eventEligibilityLabel(event: PublicEvent) {
  const forms = [...eventEligibleForms(event)].sort((a, b) => a - b);
  const groups: string[] = [];
  for (let index = 0; index < forms.length; index++) {
    const start = forms[index];
    let end = start;
    while (forms[index + 1] === end + 1) end = forms[++index];
    groups.push(start === end ? `S${start}` : `S${start} - S${end}`);
  }
  return groups.join(', ');
}
export function eventScopeLabel(event: PublicEvent) {
  return eventEligibleForms(event).length === 6 ? 'School-wide' : eventEligibilityLabel(event);
}
export function eventAwardsLabel(event: PublicEvent) {
  return `${event.prize} (${event.winningPlaces} ${event.winningPlaces === 1 ? 'Winner' : 'Winners'})`;
}
