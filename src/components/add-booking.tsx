"use client";

import { startTransition, useActionState, useState } from "react";
import { addBooking, type Saved } from "@/app/(app)/actions";
import { placeOf, type Service } from "@/lib/types";
import { lengthOf } from "@/lib/when";
import Questions from "./questions";

export default function AddBooking({ services, today, zone, demo }: { services: Service[]; today: string; zone: string; demo: boolean }) {
  const [id, setId] = useState(services[0].id);
  const [state, run, pending] = useActionState<Saved, FormData>(addBooking, {});
  const [edited, setEdited] = useState(false); // a warning only covers the time it was about
  const s = services.find((x) => x.id === id) ?? services[0];
  const warning = !edited && state.warning;
  return (
    <form
      className="card pad stack"
      noValidate
      onChange={() => setEdited(true)}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        if (warning) fd.set("anyway", "on");
        setEdited(false);
        startTransition(() => run(fd));
      }}
    >
      <div className="grid">
        <label>Service<select name="service" value={id} onChange={(e) => setId(e.target.value)}>{services.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label>Date<input name="day" type="date" min={today} defaultValue={today} /></label>
        <label>Time<input name="time" type="time" step={300} /></label>
      </div>
      <p className="meta">{[lengthOf(s.minutes), placeOf(s)].filter(Boolean).join(", ")}. Times are {zone} time.</p>
      <div className="grid">
        <label>Client&apos;s name<input name="name" maxLength={120} autoComplete="off" /></label>
        <label>Client&apos;s email<input name="email" type="email" maxLength={254} autoComplete="off" /></label>
      </div>
      {s.questions.length > 0 && (
        <div className="stack" key={s.id}>
          <p className="meta">Fill in what you know. You can leave these blank.</p>
          <Questions questions={s.questions} optional />
        </div>
      )}
      {!edited && state.error && <p className="err" role="alert">{state.error}</p>}
      {warning && <p className="err" role="alert">{warning} Book it anyway?</p>}
      <div className="row">
        <button className="btn pri" disabled={pending}>{pending ? "Booking…" : warning ? "Book anyway" : "Book it"}</button>
        {demo && <span className="meta">Demo bookings don&apos;t email anyone.</span>}
      </div>
    </form>
  );
}
