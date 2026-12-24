"use client";

import { useState } from "react";
import { dateOf } from "@/lib/when";

export default function DaysOff({ initial }: { initial: string[] }) {
  const [days, setDays] = useState(initial);
  const [next, setNext] = useState("");
  return (
    <div className="stack">
      <input type="hidden" name="days_off" value={days.join(",")} />
      <div className="row">
        {days.map((d) => <button type="button" className="btn" key={d} aria-label={`Remove ${d}`} onClick={() => setDays(days.filter((x) => x !== d))}>{dateOf(d + "T12:00Z", "UTC")}, {d.slice(0, 4)} ✕</button>)}
        {!days.length && <p className="meta">None added.</p>}
      </div>
      <div className="row">
        <input type="date" aria-label="Day off" style={{ width: 190 }} value={next} onChange={(e) => setNext(e.target.value)} />
        <button type="button" className="btn" disabled={!next} onClick={() => { setDays([...new Set([...days, next])].sort()); setNext(""); }}>Add day off</button>
      </div>
    </div>
  );
}
