"use client";

import { startTransition, useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { addBooking, type Saved } from "@/app/(app)/actions";
import type { Question } from "@/lib/types";
import { lengthOf, whenOf, zoneName } from "@/lib/when";
import Questions from "./questions";
import TimePicker from "./time-picker";

type Props = {
  slots: number[] | null; // null when Google Calendar can't be checked
  businessTz: string;
  service: { id: string; name: string; minutes: number; place: string; questions: Question[] };
  today: string;
  demo: boolean;
  side: React.ReactNode;
};
/** The owner's version of the public page: the same calendar, plus a way to use a time that isn't listed. */
export default function AddBooking({ slots, businessTz, service: s, today, demo, side }: Props) {
  const [tz, setTz] = useState(businessTz);
  const [at, setAt] = useState<number>();
  const [step, setStep] = useState<"pick" | "listed" | "other">("pick");
  const [state, run, pending] = useActionState<Saved, FormData>(addBooking, {});
  const [edited, setEdited] = useState(false); // a warning only covers the time it was about
  const router = useRouter();
  const go = (to: typeof step) => {
    setStep(to);
    setEdited(true);
    window.scrollTo(0, 0);
  };
  const warning = !edited && state.warning;
  // The form stays in the page while a new time is chosen, so nothing typed is lost.
  return (
    <>
      <div className="bd" style={step === "pick" ? undefined : { display: "none" }}>
        <div className="sv">{side}</div>
        <div>
          {slots ? <TimePicker slots={slots} businessTz={businessTz} tz={tz} setTz={setTz} onPick={(t) => { setAt(t); go("listed"); }} /> : <div className="f stack"><h2>We can&apos;t check your calendar right now</h2><p>Reload to try again, or enter a time yourself.</p></div>}
          <div className="other"><button type="button" className="btn" onClick={() => go("other")}>Use a time that isn&apos;t listed</button></div>
        </div>
      </div>
      <form
        className="f stack"
        noValidate
        style={step === "pick" ? { display: "none" } : undefined}
        onChange={() => setEdited(true)}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          if (warning) fd.set("anyway", "on");
          setEdited(false);
          startTransition(() => run(fd));
        }}
      >
        <div>
          <h2>{s.name}</h2>
          <p>{step === "listed" && at !== undefined && `${whenOf(at, tz)}, `}{lengthOf(s.minutes)}{s.place && `. ${s.place}`}</p>
        </div>
        <input type="hidden" name="service" value={s.id} />
        <input type="hidden" name="tz" value={tz} />
        {step === "other" ? (
          <>
            <div className="grid">
              <label>Date<input name="day" type="date" min={today} defaultValue={today} /></label>
              <label>Time<input name="time" type="time" step={300} /></label>
            </div>
            <p className="meta">In {zoneName(businessTz)} time. Your working hours and days off don&apos;t apply here.</p>
          </>
        ) : <input type="hidden" name="at" value={at ?? ""} />}
        <div className="grid">
          <label>Client&apos;s name<input name="name" maxLength={120} autoComplete="off" /></label>
          <label>Client&apos;s email<input name="email" type="email" maxLength={254} autoComplete="off" /></label>
        </div>
        {s.questions.length > 0 && <p className="meta">Fill in what you know. You can leave these blank.</p>}
        <Questions questions={s.questions} optional />
        {!edited && state.error && <p className="err" role="alert">{state.error}</p>}
        {warning && <p className="err" role="alert">{warning} Book it anyway?</p>}
        <div className="row">
          <button className="btn go" disabled={pending}>{pending ? "Booking…" : warning ? "Book anyway" : "Confirm booking"}</button>
          <button type="button" className="btn" disabled={pending} onClick={() => { go("pick"); router.refresh(); }}>Choose another time</button>
          {demo && <span className="meta">Demo bookings don&apos;t email anyone.</span>}
        </div>
      </form>
    </>
  );
}
