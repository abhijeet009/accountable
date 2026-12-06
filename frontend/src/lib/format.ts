// Formats for money, dates, percentages and recent times (spec section 1.5). en-US, US dollars.
const moneyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const compactFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const dateFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const shortFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const dayNameFmt = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

/** $12,500 */
export const money = (n: number) => moneyFmt.format(n);

/** $163K, $1.2M */
export const moneyShort = (n: number) => compactFmt.format(n);

/** 75% */
export const percent = (n: number) => `${Math.round(n)}%`;

/** Reads "2026-11-29" as a local date, and a date-time without an offset as local time. */
export function parseDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(value);
}

/** Nov 29, 2026 */
export const date = (value: string | Date) => dateFmt.format(parseDate(value));

/** Nov 29 inside the current year, otherwise Nov 29, 2026. */
export function shortDate(value: string | Date, now: Date = new Date()) {
  const d = parseDate(value);
  return d.getFullYear() === now.getFullYear() ? shortFmt.format(d) : dateFmt.format(d);
}

/** SUN NOV 29 2026, for the dashboard header. */
export const headerDate = (d: Date = new Date()) =>
  dayNameFmt.format(d).replaceAll(',', '').toUpperCase();

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Recent activity: 14:05 today, Yesterday, then Nov 27. */
export function recentTime(value: string | Date, now: Date = new Date()) {
  const d = parseDate(value);
  const days = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / 86_400_000);
  if (days <= 0) return timeFmt.format(d);
  if (days === 1) return 'Yesterday';
  return shortDate(d, now);
}

/** Relative age for recent items: Just now, 5m, 2h, Yesterday, then the date. */
export function relativeTime(value: string | Date, now: Date = new Date()) {
  const d = parseDate(value);
  const minutes = Math.floor((now.getTime() - d.getTime()) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 24 * 60 && startOfDay(d).getTime() === startOfDay(now).getTime())
    return `${Math.floor(minutes / 60)}h`;
  return recentTime(d, now);
}

/** Today in local time as 2026-11-29, for date inputs. */
export function isoDate(d: Date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local time as 2026-11-29T14:05, for datetime-local inputs. */
export function isoDateTime(d: Date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${isoDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Initials for an avatar: "Priya Raman" → "PR". */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

/** "1 contact", "3 contacts" */
export const plural = (n: number, word: string, many = `${word}s`) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? word : many}`;

/** A web address without the scheme, for display. */
export const displayUrl = (url: string) => url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
