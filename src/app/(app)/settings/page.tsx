import { ActionButton, SaveForm } from "@/components/save-form";
import { getConnection, googleEnabled, listCalendars } from "@/lib/google";
import { SAMPLES } from "@/lib/samples";
import { getSession } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import { adminClient } from "@/lib/supabase/admin";
import { ACCENTS } from "@/lib/types";
import { disconnectGoogle, loadSample, saveGoogle, savePage } from "../actions";

const SAID: Record<string, [ok: boolean, text: string]> = {
  connected: [true, "Google Calendar is connected. Check the options below."],
  cancelled: [false, "Google Calendar wasn't connected, because the request was declined."],
  scopes: [false, "Google Calendar wasn't connected. On Google's page, leave every calendar box ticked and try again."],
  failed: [false, "Google Calendar didn't connect. Please try again."],
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const said = SAID[(await searchParams).google ?? ""];
  const { supabase, workspaceId, page: p, isDemo } = await getSession();
  const admin = adminClient();
  const [c, { count }, site] = await Promise.all([getConnection(admin, workspaceId), supabase.from("bookings").select("id", { count: "exact", head: true }), siteUrl()]);
  const calendars = c ? await listCalendars(admin, c).catch(() => null) : null;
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

        <section className="card pad stack" id="google">
          <h2>Google Calendar</h2>
          {said && <p className={said[0] ? "okmsg" : "err"} role="status">{said[1]}</p>}
          {isDemo ? (
            <p>Demo accounts don&apos;t connect to a real calendar, so nothing here can email anyone.</p>
          ) : !googleEnabled() ? (
            <p>Not set up yet. Add the Google keys to the site first. The README has the steps.</p>
          ) : !c ? (
            <>
              <p>Hides times when you&apos;re already busy, and puts new bookings on your calendar.</p>
              <div><a className="btn pri" href="/connect/google">Connect Google Calendar</a></div>
            </>
          ) : (
            <>
              <div className="row sp"><p>Connected{c.account_email && <> as <strong>{c.account_email}</strong></>}</p><ActionButton action={disconnectGoogle} label="Disconnect" ask="Disconnect Google Calendar?" /></div>
              {c.last_error && <p className="err">{c.last_error} <a href="/connect/google">Connect again</a></p>}
              {!calendars && !c.last_error && <p className="err">Couldn&apos;t reach Google just now. Reload to see the options. <a href="/connect/google">Connect again</a></p>}
              {calendars && (
                <SaveForm action={saveGoogle}>
                  <fieldset><legend>Don&apos;t offer times when I&apos;m busy on</legend>{calendars.map((x) => <label className="c" key={x.id}><input type="checkbox" name="check" value={x.id} defaultChecked={c.check_calendars.includes(x.id)} />{x.name}</label>)}</fieldset>
                  <label>Put new bookings on<select name="add_to" defaultValue={c.add_to_calendar}>{calendars.filter((x) => x.owned).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                  <div>
                    <label className="c"><input type="checkbox" name="invite" defaultChecked={c.invite_client} />Email the client a calendar invitation, and updates if it moves or is cancelled</label>
                    <label className="c"><input type="checkbox" name="answers" defaultChecked={c.include_answers} />Put the client&apos;s answers in the calendar event</label>
                    <label className="c"><input type="checkbox" name="two_way" defaultChecked={c.two_way} />When I move or delete a booking in Google Calendar, change it here too</label>
                  </div>
                </SaveForm>
              )}
            </>
          )}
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
