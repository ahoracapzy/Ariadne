import { randomBytes } from 'node:crypto';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;

function fold(line: string): string {
  // RFC 5545: lines should not exceed 75 octets.
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest, 'utf8') > 74) {
    let cut = 74;
    while (Buffer.byteLength(rest.slice(0, cut), 'utf8') > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = ' ' + rest.slice(cut);
  }
  out.push(rest);
  return out.join('\r\n');
}

const text = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/** A repeating all-day reminder every three months, starting three months from `now`. */
export function buildReviewCalendar(t: { (k: string): string }, now = new Date()): string {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 3, now.getUTCDate()));
  const end = new Date(start.getTime() + 86_400_000);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ariadne//Ariadne//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${randomBytes(12).toString('hex')}@ariadne`,
    `DTSTAMP:${ymd(now)}T000000Z`,
    `DTSTART;VALUE=DATE:${ymd(start)}`,
    `DTEND;VALUE=DATE:${ymd(end)}`,
    'RRULE:FREQ=MONTHLY;INTERVAL=3',
    `SUMMARY:${text(t('ics.sum'))}`,
    `DESCRIPTION:${text(t('ics.desc'))}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${text(t('ics.sum'))}`,
    'TRIGGER:-PT12H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

export interface CalendarItem {
  /** Shown as the event title, for example "Passport: renewal or expiry". */
  title: string;
  /** YYYY-MM-DD */
  date: string;
}

/** One all-day event for each date in the guide, with a reminder two weeks before. */
export function buildDatesCalendar(items: CalendarItem[], now = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ariadne//Ariadne dates//EN', 'CALSCALE:GREGORIAN'];
  for (const it of items) {
    const [y, m, d] = it.date.split('-').map(Number) as [number, number, number];
    const start = new Date(Date.UTC(y, m - 1, d));
    const end = new Date(start.getTime() + 86_400_000);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${randomBytes(12).toString('hex')}@ariadne`,
      `DTSTAMP:${ymd(now)}T000000Z`,
      `DTSTART;VALUE=DATE:${ymd(start)}`,
      `DTEND;VALUE=DATE:${ymd(end)}`,
      `SUMMARY:${text(it.title)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${text(it.title)}`,
      'TRIGGER:-P14D',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
