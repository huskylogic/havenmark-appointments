// Works out open appointment times. Pure functions with no database or network, so
// every rule can be tested. Times are milliseconds (UTC); days are YYYY-MM-DD.
import type { DayHours } from "./types.ts";

export const MIN = 60_000;
/** `travel` is minutes to keep free on both sides, when that is more than the usual gap. */
export type Span = { start: number; end: number; travel?: number };

const cache = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string) {
  let f = cache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    cache.set(tz, f);
  }
  return f;
}
/** What a clock on the wall in tz shows, written as if it were UTC. */
function wall(ms: number, tz: string) {
  const p: Record<string, number> = {};
  for (const x of formatter(tz).formatToParts(ms)) p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
}
export const dayKey = (ms: number, tz: string) => new Date(wall(ms, tz)).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
export const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export function isTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** A clock time on a day in tz, or null when a clock change skips it. */
export function toUtc(day: string, minutes: number, tz: string): number | null {
  const want = Date.parse(day + "T00:00Z") + minutes * MIN;
  let t = want;
  for (let i = 0; i < 3; i++) t += want - wall(t, tz);
  return wall(t, tz) === want ? t : null;
}

/** Takes one span out of a list: a booking being moved shouldn't block its own old time. */
export function without(list: Span[], cut: Span): Span[] {
  return list.flatMap((s) => {
    if (s.end <= cut.start || s.start >= cut.end) return [s];
    const out: Span[] = [];
    if (s.start < cut.start) out.push({ start: s.start, end: cut.start });
    if (s.end > cut.end) out.push({ start: cut.end, end: s.end });
    return out;
  });
}

export type Rules = {
  tz: string;
  hours: DayHours[];
  buffer_min: number;
  notice_hours: number;
  ahead_days: number;
  max_per_day: number;
  days_off: string[];
};

export function openSlots(o: { minutes: number; travel?: number; rules: Rules; booked: Span[]; busy?: Span[]; now: number }): number[] {
  const { rules: r, now } = o;
  const len = o.minutes * MIN;
  const gap = (b: Span) => Math.max(r.buffer_min, o.travel ?? 0, b.travel ?? 0) * MIN;
  const step = o.minutes <= 15 ? 15 : 30;
  const taken = [...o.booked, ...(o.busy ?? [])];
  const perDay = new Map<string, number>();
  for (const b of o.booked) {
    const k = dayKey(b.start, r.tz);
    perDay.set(k, (perDay.get(k) ?? 0) + 1);
  }
  const today = dayKey(now, r.tz);
  const out: number[] = [];
  for (let d = 0; d <= r.ahead_days; d++) {
    const day = addDays(today, d);
    const h = r.hours[new Date(day + "T00:00Z").getUTCDay()];
    if (!h?.on || r.days_off.includes(day)) continue;
    if (r.max_per_day && (perDay.get(day) ?? 0) >= r.max_per_day) continue;
    for (let m = minutesOf(h.from); m + o.minutes <= minutesOf(h.to); m += step) {
      const t = toUtc(day, m, r.tz);
      if (t === null || t < now + r.notice_hours * 60 * MIN) continue;
      if (taken.some((b) => t - gap(b) < b.end && t + len + gap(b) > b.start)) continue;
      out.push(t);
    }
  }
  return out;
}
