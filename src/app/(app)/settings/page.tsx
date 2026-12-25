import { SaveForm } from "@/components/save-form";
import { getConnection } from "@/lib/google";
import { SAMPLES } from "@/lib/samples";
import { getSession } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import { adminClient } from "@/lib/supabase/admin";
import { ACCENTS } from "@/lib/types";
import { loadSample, savePage } from "../actions";

export default async function SettingsPage() {
  const { supabase, workspaceId, page: p, isDemo } = await getSession();
  const [c, { count }, site] = await Promise.all([getConnection(adminClient(), workspaceId), supabase.from("bookings").select("id", { count: "exact", head: true }), siteUrl()]);
  return (
    <>
      <h1 className="head">Settings</h1>
      <div className="stack">
        <section className="card pad stack">
          <h2>Booking page</h2>
          <SaveForm action={savePage}>
            <label className="c"><input key={String(p.is_open)} type="checkbox" name="is_open" defaultChecked={p.is_open} />Open for booking</label>
            <div className="grid">
              <label>Business name<input name="title" required maxLength={120} defaultValue={p.title} /></label>
              <label>Link<input name="slug" required maxLength={40} defaultValue={p.slug} autoCapitalize="none" spellCheck={false} /><span className="meta">{site.replace(/^https?:\/\//, "")}/b/{p.slug}</span></label>
            </div>
            <label>Welcome message<textarea name="intro" maxLength={600} defaultValue={p.intro} /></label>
            {/* The keys refresh these two when a sample business is loaded. */}
            <fieldset><legend style={{ marginBottom: 8 }}>Color</legend><div className="sw">{ACCENTS.map((a, i) => <input key={`${a}${a === p.accent}`} type="radio" name="accent" value={a} defaultChecked={a === p.accent} aria-label={`Color ${i + 1}`} style={{ background: a }} />)}</div></fieldset>
          </SaveForm>
        </section>

        {(isDemo || (!count && !c)) && (
          <section className="card pad stack">
            <h2>Demo data</h2>
            <p>{isDemo ? "Switch businesses, or load the same one again to start fresh. This replaces everything in this demo account." : "For a separate demo login. This turns the account into a demo and replaces its services and hours with a made-up business."}</p>
            <SaveForm action={loadSample} label={isDemo ? "Load it" : "Make this a demo account"}>
              <label>Sample business<select name="sample">{Object.entries(SAMPLES).map(([k, s]) => <option key={k} value={k}>{s.label}: {s.title}</option>)}</select></label>
            </SaveForm>
          </section>
        )}
      </div>
    </>
  );
}
