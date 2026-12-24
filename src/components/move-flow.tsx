"use client";

import { startTransition, useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import type { BookState } from "@/app/b/[slug]/actions";
import { whenOf } from "@/lib/when";
import TimePicker, { useVisitorZone } from "./time-picker";

export default function MoveFlow({ slots, businessTz, action }: { slots: number[]; businessTz: string; action: (prev: BookState, fd: FormData) => Promise<BookState> }) {
  const own = useVisitorZone(businessTz);
  const [chosen, setTz] = useState<string>();
  const tz = chosen ?? own;
  const [at, setAt] = useState<number>();
  const router = useRouter();
  const [state, run, pending] = useActionState<BookState, FormData>(async (prev, fd) => {
    const r = await action(prev, fd);
    setAt(undefined);
    if (r.pick) router.refresh();
    return r;
  }, {});
  if (at)
    return (
      <div className="f stack">
        <h2>Move it to {whenOf(at, tz)}?</h2>
        <div className="row">
          <button className="btn go" disabled={pending} onClick={() => { const fd = new FormData(); fd.set("at", String(at)); fd.set("tz", tz); startTransition(() => run(fd)); }}>{pending ? "Moving…" : "Yes, move it"}</button>
          <button className="btn" disabled={pending} onClick={() => setAt(undefined)}>Pick another time</button>
        </div>
      </div>
    );
  return (
    <>
      {state.error && <p className="err" role="alert" style={{ margin: 18 }}>{state.error}</p>}
      <TimePicker slots={slots} businessTz={businessTz} tz={tz} setTz={setTz} onPick={setAt} />
    </>
  );
}
