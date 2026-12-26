/* eslint-disable @next/next/no-html-link-for-pages -- the Connect buttons leave the site, so they must be plain links */
import { ActionButton, SaveForm } from "@/components/save-form";
import { getConnection, googleEnabled, listCalendars } from "@/lib/google";
import { getSession } from "@/lib/session";
import { adminClient } from "@/lib/supabase/admin";
import { getZoom, zoomEnabled } from "@/lib/zoom";
import { disconnectGoogle, disconnectZoomAction, saveGoogle } from "../actions";

const ZOOM_SAID: Record<string, [ok: boolean, text: string]> = {
  connected: [true, "Zoom is connected. Choose Zoom for a service in Services and questions."],
  cancelled: [false, "Zoom wasn't connected, because the request was declined."],
  failed: [false, "Zoom didn't connect. Please try again."],
};
const SAID: Record<string, [ok: boolean, text: string]> = {
  connected: [true, "Google Calendar is connected. Check the options below."],
  cancelled: [false, "Google Calendar wasn't connected, because the request was declined."],
  scopes: [false, "Google Calendar wasn't connected. On Google's page, leave every calendar box ticked and try again."],
  failed: [false, "Google Calendar didn't connect. Please try again."],
};

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ google?: string; zoom?: string }> }) {
  const q = await searchParams;
  const said = SAID[q.google ?? ""];
  const zoomSaid = ZOOM_SAID[q.zoom ?? ""];
  const { workspaceId, isDemo, zoom } = await getSession();
  const admin = adminClient();
  const [c, z] = await Promise.all([getConnection(admin, workspaceId), getZoom(admin, workspaceId)]);
  const calendars = c ? await listCalendars(admin, c).catch(() => null) : null;
  return (
    <>
      <div className="head"><h1>Integrations</h1><p className="meta">Connect the other tools you use.</p></div>
      <div className="stack">
        <section className="card pad stack" id="google">
          <div className="row sp">
            <h2>Google Calendar</h2>
            {!isDemo && googleEnabled() && <span className={c && !c.last_error ? "tag on" : "tag"}>{!c ? "Not connected" : c.last_error ? "Needs attention" : "Connected"}</span>}
          </div>
          {said && <p className={said[0] ? "okmsg" : "err"} role="status">{said[1]}</p>}
          {isDemo ? (
            <p>Demo accounts don&apos;t connect to a real calendar, so nothing here can email anyone.</p>
          ) : !googleEnabled() ? (
            <p>Google Calendar isn&apos;t available yet. Please check back soon.</p>
          ) : !c ? (
            <>
              <p>Hides times when you&apos;re already busy, and puts new bookings on your calendar.</p>
              <div><a className="btn pri" href="/connect/google">Connect Google Calendar</a></div>
            </>
          ) : (
            <>
              <div className="row sp"><p>Signed in{c.account_email && <> as <strong>{c.account_email}</strong></>}</p><ActionButton action={disconnectGoogle} label="Disconnect" ask="Disconnect Google Calendar?" /></div>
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

        {zoom && <section className="card pad stack" id="zoom">
          <div className="row sp">
            <h2>Zoom</h2>
            {!isDemo && zoomEnabled() && <span className={z && !z.last_error ? "tag on" : "tag"}>{!z ? "Not connected" : z.last_error ? "Needs attention" : "Connected"}</span>}
          </div>
          {zoomSaid && <p className={zoomSaid[0] ? "okmsg" : "err"} role="status">{zoomSaid[1]}</p>}
          {isDemo ? (
            <p>Demo accounts don&apos;t connect to Zoom.</p>
          ) : !zoomEnabled() ? (
            <p>Zoom isn&apos;t available yet. Please check back soon.</p>
          ) : !z ? (
            <>
              <p>Makes a Zoom link for each booking, and keeps the time right if it moves.</p>
              <div><a className="btn pri" href="/connect/zoom">Connect Zoom</a></div>
            </>
          ) : (
            <>
              <div className="row sp"><p>Signed in{z.account_email && <> as <strong>{z.account_email}</strong></>}</p><ActionButton action={disconnectZoomAction} label="Disconnect" ask="Disconnect Zoom?" /></div>
              {z.last_error && <p className="err">{z.last_error} <a href="/connect/zoom">Connect again</a></p>}
            </>
          )}
        </section>}
      </div>
    </>
  );
}
