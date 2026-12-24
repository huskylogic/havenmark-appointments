"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { dayKey } from "@/lib/slots";
import { ZONES, dateOf, timeOf, zoneName, zoneOf } from "@/lib/when";

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const never = () => () => {};
/** The visitor's own time zone; the business's until the browser takes over. */
export const useVisitorZone = (fallback: string) => useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => fallback);

export default function TimePicker({ slots, businessTz, tz, setTz, onPick }: { slots: number[]; businessTz: string; tz: string; setTz: (tz: string) => void; onPick: (t: number) => void }) {
  const own = useVisitorZone(businessTz);
  const byDay = useMemo(() => {
    const m: Record<string, number[]> = {};
    for (const t of slots) (m[dayKey(t, tz)] ??= []).push(t);
    return m;
  }, [slots, tz]);
  const days = Object.keys(byDay).sort();
  const [picked, setPicked] = useState<string>();
  const [shown, setShown] = useState<string>();
  const day = picked && byDay[picked] ? picked : days[0];
  if (!day) return <div className="f stack"><h2>No open times</h2><p>Everything is booked for now. Please check back soon.</p></div>;
  const month = shown ?? day.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const go = (n: number) => setShown(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));
  const zones = [...new Set([own, businessTz, tz, ...ZONES])];
  return (
    <div className="wk">
      <div>
        <div className="row sp">
          <h2>{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
          <div className="row">
            <button type="button" className="btn" aria-label="Previous month" disabled={month <= days[0].slice(0, 7)} onClick={() => go(-1)}>←</button>
            <button type="button" className="btn" aria-label="Next month" disabled={month >= days[days.length - 1].slice(0, 7)} onClick={() => go(1)}>→</button>
          </div>
        </div>
        <div className="cal">
          {WEEK.map((d) => <span key={d}>{d}</span>)}
          {Array.from({ length: new Date(Date.UTC(y, m - 1, 1)).getUTCDay() }, (_, i) => <i key={i} />)}
          {Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => {
            const k = `${month}-${String(i + 1).padStart(2, "0")}`;
            const n = byDay[k]?.length ?? 0;
            return <button type="button" key={k} disabled={!n} aria-pressed={k === day} aria-label={`${dateOf(k + "T12:00Z", "UTC")}, ${n ? `${n} times open` : "no times"}`} onClick={() => setPicked(k)}>{i + 1}</button>;
          })}
        </div>
      </div>
      <div>
        <h2>{dateOf(byDay[day][0], tz)}</h2>
        <p className="meta">{byDay[day].length === 1 ? "1 time open" : `${byDay[day].length} times open`}</p>
        <div className="tm">{byDay[day].map((t) => <button type="button" key={t} onClick={() => onPick(t)}>{timeOf(t, tz)}</button>)}</div>
        <label>Times shown in<select value={tz} onChange={(e) => { setTz(e.target.value); setPicked(undefined); setShown(undefined); }}>{zones.map((z) => <option key={z} value={z} suppressHydrationWarning>{zoneName(z)} ({zoneOf(slots[0], z)})</option>)}</select></label>
      </div>
    </div>
  );
}
