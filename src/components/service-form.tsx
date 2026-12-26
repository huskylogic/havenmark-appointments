"use client";

import { useState } from "react";
import { deleteService, saveService } from "@/app/(app)/actions";
import type { Question, QuestionKind, Service, Video } from "@/lib/types";
import { lengthOf } from "@/lib/when";
import { ActionButton, SaveForm } from "./save-form";

const KINDS: [QuestionKind, string][] = [["short", "Short answer"], ["long", "Long answer"], ["choice", "Pick one"], ["yesno", "Yes or no"]];
const TRAVEL = [0, 10, 15, 20, 30, 45, 60, 90, 120];
const LENGTHS = [15, 20, 30, 45, 60, 90, 120, 180, 240];

export default function ServiceForm({ service: s, meet, zoom }: { service?: Service; meet: boolean; zoom: boolean }) {
  const [qs, setQs] = useState<Question[]>(s?.questions ?? []);
  const [video, setVideo] = useState<Video>(s?.video ?? "none");
  const set = (i: number, patch: Partial<Question>) => setQs(qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const lengths = s && !LENGTHS.includes(s.minutes) ? [...LENGTHS, s.minutes].sort((a, b) => a - b) : LENGTHS;
  return (
    <section className="card pad">
      <SaveForm action={saveService} label={s ? "Save" : "Add service"}>
        <input type="hidden" name="id" value={s?.id ?? ""} />
        <input type="hidden" name="questions" value={JSON.stringify(qs)} />
        <div className="grid">
          <label>Service name<input name="name" required maxLength={120} defaultValue={s?.name} /></label>
          <label>Length<select name="minutes" defaultValue={s?.minutes ?? 30}>{lengths.map((n) => <option key={n} value={n}>{lengthOf(n)}</option>)}</select></label>
          <label>
            How you meet
            <select name="video" value={video} onChange={(e) => setVideo(e.target.value as Video)}>
              <option value="none">Phone or in person</option>
              {(meet || s?.video === "meet") && <option value="meet">Google Meet</option>}
              {(zoom || s?.video === "zoom") && <option value="zoom">Zoom</option>}
            </select>
          </label>
          <label style={video === "none" ? undefined : { display: "none" }}>Where<input name="place" maxLength={200} defaultValue={s?.place ?? "Phone"} /></label>
          <label style={video === "none" ? undefined : { display: "none" }}>Travel time each way<select name="travel_min" defaultValue={s?.travel_min ?? 0}>{TRAVEL.map((n) => <option key={n} value={n}>{n ? lengthOf(n) : "None"}</option>)}</select></label>
          <label>Short description<input name="description" maxLength={300} defaultValue={s?.description} /></label>
        </div>
        {video === "none" && <p className="meta">Travel time is kept free before and after each of these appointments. Clients don&apos;t see it.</p>}
        {video !== "none" ? <p className="meta">Every booking gets its own link.</p> : !meet && !zoom && <p className="meta">To offer video calls, connect Google Calendar in Integrations.</p>}
        <div>
          <h3>Questions to ask</h3>
          <p className="meta" style={{ paddingBottom: 8 }}>Name and email are always asked, so you don&apos;t need to add them.</p>
          {qs.map((q, i) => (
            <div className="q" key={q.id}>
              <input aria-label={`Question ${i + 1}`} maxLength={200} value={q.label} onChange={(e) => set(i, { label: e.target.value })} />
              <select aria-label="Answer type" value={q.kind} onChange={(e) => set(i, { kind: e.target.value as QuestionKind })}>{KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
              <label className="c"><input type="checkbox" checked={q.required} onChange={(e) => set(i, { required: e.target.checked })} />Required</label>
              <span className="row" style={{ flexWrap: "nowrap", gap: 0 }}>
                <button type="button" className="btn quiet" aria-label={`Move question ${i + 1} up`} disabled={!i} onClick={() => setQs(qs.map((x, j) => (j === i - 1 ? q : j === i ? qs[i - 1] : x)))}>↑</button>
                <button type="button" className="btn quiet" onClick={() => setQs(qs.filter((_, j) => j !== i))}>Remove</button>
              </span>
              {q.kind === "choice" && <textarea aria-label="Choices, one per line" placeholder="Choices, one per line" value={q.options.join("\n")} onChange={(e) => set(i, { options: e.target.value.split("\n") })} />}
            </div>
          ))}
          <button type="button" className="btn" disabled={qs.length >= 20} onClick={() => setQs([...qs, { id: crypto.randomUUID().slice(0, 8), label: "", kind: "short", required: false, options: [] }])}>Add a question</button>
        </div>
      </SaveForm>
      {s && <div className="row" style={{ justifyContent: "flex-end" }}><ActionButton action={deleteService} id={s.id} label="Delete service" ask={`Delete ${s.name}?`} /></div>}
    </section>
  );
}
