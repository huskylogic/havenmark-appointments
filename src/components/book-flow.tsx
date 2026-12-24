"use client";

import { startTransition, useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import type { BookState } from "@/app/b/[slug]/actions";
import type { Question } from "@/lib/types";
import { lengthOf, whenOf } from "@/lib/when";
import TimePicker, { useVisitorZone } from "./time-picker";

type Props = {
  slots: number[];
  businessTz: string;
  service: { name: string; minutes: number; place: string; questions: Question[] };
  action: (prev: BookState, fd: FormData) => Promise<BookState>;
  side: React.ReactNode;
};
export default function BookFlow({ slots, businessTz, service: s, action, side }: Props) {
  const own = useVisitorZone(businessTz);
  const [chosen, setTz] = useState<string>();
  const tz = chosen ?? own;
  const [at, setAt] = useState<number>();
  const [choosing, setChoosing] = useState(true);
  const router = useRouter();
  const [state, run, pending] = useActionState<BookState, FormData>(async (prev, fd) => {
    const r = await action(prev, fd);
    if (r.pick) {
      setChoosing(true);
      router.refresh();
    } else if (r.field) document.getElementsByName(r.field)[0]?.focus();
    return r;
  }, {});
  const pick = (t: number) => {
    setAt(t);
    setChoosing(false);
    window.scrollTo(0, 0);
  };
  // The form stays in the page while a new time is chosen, so nothing typed is lost.
  return (
    <>
      <div className="bd" hidden={!choosing} style={choosing ? undefined : { display: "none" }}>
        <div className="sv">{side}</div>
        <div>
          {state.pick && <p className="err" role="alert" style={{ margin: 18 }}>{state.error}</p>}
          <TimePicker slots={slots} businessTz={businessTz} tz={tz} setTz={setTz} onPick={pick} />
        </div>
      </div>
      {at !== undefined && (
        <form
          className="f stack"
          noValidate
          style={choosing ? { display: "none" } : undefined}
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(() => run(fd));
          }}
        >
          <div>
            <h2>{s.name}</h2>
            <p>{whenOf(at, tz)}, {lengthOf(s.minutes)}{s.place && `. ${s.place}`}</p>
          </div>
          <input type="hidden" name="at" value={at} />
          <input type="hidden" name="tz" value={tz} />
          <div className="trap" aria-hidden="true"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
          <div className="grid">
            <label>Your name<input name="name" autoComplete="name" maxLength={120} /></label>
            <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} /></label>
          </div>
          {s.questions.map((q) => {
            const name = `q_${q.id}`;
            const text = <span>{q.label}{!q.required && <span className="meta"> optional</span>}</span>;
            if (q.kind === "short") return <label key={q.id}>{text}<input name={name} maxLength={300} /></label>;
            if (q.kind === "long") return <label key={q.id}>{text}<textarea name={name} maxLength={2000} /></label>;
            return (
              <fieldset key={q.id}>
                <legend>{text}</legend>
                <div className="row" style={{ columnGap: 20 }}>{(q.kind === "yesno" ? ["Yes", "No"] : q.options).map((o) => <label className="c" key={o}><input type="radio" name={name} value={o} />{o}</label>)}</div>
              </fieldset>
            );
          })}
          <p className="meta">Please don&apos;t include passport, card or medical details here.</p>
          {state.error && !state.pick && <p className="err" role="alert">{state.error}</p>}
          <div className="row">
            <button className="btn go" disabled={pending}>{pending ? "Booking…" : "Confirm booking"}</button>
            <button type="button" className="btn" disabled={pending} onClick={() => setChoosing(true)}>Choose another time</button>
          </div>
        </form>
      )}
    </>
  );
}
