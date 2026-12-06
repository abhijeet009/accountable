import { describe, expect, it } from 'vitest';
import {
  date,
  displayUrl,
  headerDate,
  initials,
  isoDate,
  isoDateTime,
  money,
  moneyShort,
  percent,
  plural,
  recentTime,
  relativeTime,
  shortDate,
} from './format';

describe('format (spec section 1.5)', () => {
  it('money in whole dollars', () => {
    expect(money(12500)).toBe('$12,500');
    expect(money(0)).toBe('$0');
  });
  it('compact money for charts and totals', () => {
    expect(moneyShort(163000)).toBe('$163K');
    expect(moneyShort(1230000)).toBe('$1.2M');
  });
  it('dates', () => {
    expect(date('2026-11-29')).toBe('Nov 29, 2026');
    expect(shortDate('2026-11-29', new Date(2026, 5, 1))).toBe('Nov 29');
    expect(shortDate('2027-01-05', new Date(2026, 5, 1))).toBe('Jan 5, 2027');
    expect(headerDate(new Date(2026, 10, 29))).toBe('SUN NOV 29 2026');
    expect(isoDate(new Date(2026, 0, 3))).toBe('2026-01-03');
  });
  it('a date-only value is read in local time, not UTC', () => {
    expect(date('2026-01-01')).toBe('Jan 1, 2026');
  });
  it('percentages', () => {
    expect(percent(75)).toBe('75%');
  });
  it('recent times', () => {
    const now = new Date(2026, 10, 29, 15, 0);
    expect(recentTime('2026-11-29T14:05:00', now)).toBe('14:05');
    expect(recentTime('2026-11-28T09:00:00', now)).toBe('Yesterday');
    expect(recentTime('2026-11-26T09:00:00', now)).toBe('Nov 26');
    expect(relativeTime('2026-11-29T14:59:40', now)).toBe('Just now');
    expect(relativeTime('2026-11-29T14:55:00', now)).toBe('5m');
    expect(relativeTime('2026-11-29T13:00:00', now)).toBe('2h');
    expect(relativeTime('2026-11-28T13:00:00', now)).toBe('Yesterday');
  });
});

describe('more formats', () => {
  it('a Date passes through unchanged and a date-time is read as given', () => {
    const d = new Date(2026, 10, 29, 14, 5);
    expect(date(d)).toBe('Nov 29, 2026');
    expect(date('2026-11-29T14:05:00')).toBe('Nov 29, 2026');
  });
  it('a relative time older than a day falls back to the date', () => {
    const now = new Date(2026, 10, 29, 15, 0);
    expect(relativeTime('2026-11-20T09:00:00', now)).toBe('Nov 20');
    expect(relativeTime('2026-11-29T15:00:00', now)).toBe('Just now');
  });
  it('a time earlier than midnight today but within 24 hours is Yesterday', () => {
    const now = new Date(2026, 10, 29, 1, 0);
    expect(relativeTime('2026-11-28T22:00:00', now)).toBe('Yesterday');
  });
  it('date-time inputs', () => {
    expect(isoDateTime(new Date(2026, 0, 3, 9, 7))).toBe('2026-01-03T09:07');
    expect(isoDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(isoDateTime()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(headerDate()).toMatch(/^[A-Z]{3} [A-Z]{3} \d{1,2} \d{4}$/);
    expect(shortDate('2026-11-29')).toMatch(/^Nov 29/);
    expect(recentTime(new Date())).toMatch(/^\d{2}:\d{2}$/);
    expect(relativeTime(new Date())).toBe('Just now');
  });
  it('initials from the first two words', () => {
    expect(initials('Priya Raman')).toBe('PR');
    expect(initials('  ada  lovelace byron ')).toBe('AL');
  });
  it('plurals', () => {
    expect(plural(1, 'contact')).toBe('1 contact');
    expect(plural(1200, 'contact')).toBe('1,200 contacts');
    expect(plural(2, 'activity', 'activities')).toBe('2 activities');
  });
  it('a web address without its scheme or trailing slash', () => {
    expect(displayUrl('HTTPS://company.com/')).toBe('company.com');
    expect(displayUrl('company.com/about')).toBe('company.com/about');
  });
});
