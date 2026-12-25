"use client";

import { startTransition, useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/post";
import type { PublicResult } from "@/lib/types";
import { whenOf } from "@/lib/when";
import TimePicker, { useVisitorZone } from "./time-picker";

export default function MoveFlow({ slots, businessTz, url }: { slots: number[]; businessTz: string; url: string }) {
  const own = useVisitorZone(businessTz);
  const [chosen, setTz] = useState<string>();
  const tz = chosen ?? own;
  const [at, setAt] = useState<number>();
  const router = useRouter();
  const [state, run, pending] = useActionState<PublicResult, FormData>(async (_, fd) => {
    const r = await post(url, fd);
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
