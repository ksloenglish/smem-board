import type { AwardPeriodDTO } from '../types';

const localDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Hong_Kong', day: 'numeric', month: 'short', year: '2-digit' });
function dateParts(ms: number) {
  const parts = localDate.formatToParts(ms);
  const get = (type: 'year' | 'month' | 'day') => parts.find(part => part.type === type)!.value;
  return { day: get('day'), month: get('month').slice(0, 3), year: get('year') };
}

export function awardPeriodButtonLabel(period: Pick<AwardPeriodDTO, 'type' | 'schoolYear' | 'label' | 'startMs' | 'endMs'>): string {
  if (period.type === 'annual') {
    const years = /^(\d{4})\s*[-–]\s*(\d{2}|\d{4})$/.exec(period.schoolYear);
    return years ? `Annual Awards ${years[1].slice(-2)}-${years[2].slice(-2)}` : period.label;
  }
  if (period.type !== 'monthly') return period.label;
  const start = dateParts(period.startMs), end = dateParts(period.endMs);
  if (start.year === end.year && start.month === end.month) return `${start.month} ${start.year}`;
  if (start.month === 'Jul' && end.month === 'Aug' && start.year === end.year) {
    return `${start.day} ${start.month} - ${end.day} ${end.month} ${end.year}`;
  }
  return period.label;
}
