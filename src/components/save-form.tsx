"use client";

import { startTransition, useActionState, useState } from "react";
import type { Saved } from "@/app/(app)/actions";

type Action = (prev: Saved, fd: FormData) => Promise<Saved>;

/** A form that says what happened and keeps what was typed when something needs fixing. */
export function SaveForm({ action, children, label = "Save", className = "stack" }: { action: Action; children: React.ReactNode; label?: string; className?: string }) {
  const [state, run, pending] = useActionState<Saved, FormData>(action, {});
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => run(fd));
      }}
    >
      {children}
      {state.error && <p className="err" role="alert">{state.error}</p>}
      {state.ok && !pending && <p className="okmsg" role="status">{state.ok}</p>}
      <div>
        <button className="btn pri" disabled={pending}>{pending ? "Saving…" : label}</button>
      </div>
    </form>
  );
}

/** One button. With `ask`, the first press asks and the second one does it. */
export function ActionButton({ action, id, label, ask }: { action: Action; id?: string; label: string; ask?: string }) {
  const [state, run, pending] = useActionState<Saved, FormData>(action, {});
  const [asking, setAsking] = useState(false);
  const go = () => {
    const fd = new FormData();
    if (id) fd.set("id", id);
    startTransition(() => run(fd));
    setAsking(false);
  };
  if (state.error) return <span className="err" role="alert">{state.error}</span>;
  if (asking)
    return (
      <span className="row">
        <span className="meta">{ask}</span>
        <button type="button" className="btn pri" onClick={go}>Yes</button>
        <button type="button" className="btn" onClick={() => setAsking(false)}>No</button>
      </span>
    );
  return (
    <button type="button" className="btn quiet" disabled={pending} onClick={() => (ask ? setAsking(true) : go())}>
      {pending ? "One moment…" : label}
    </button>
  );
}

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="linkbox">
      <input readOnly value={url} aria-label="Your booking link" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy link"}</button>
      <a className="btn" href={url} target="_blank" rel="noreferrer">Open</a>
    </div>
  );
}
