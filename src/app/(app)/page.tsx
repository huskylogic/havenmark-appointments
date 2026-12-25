import Link from "next/link";
import { ActionButton, CopyLink } from "@/components/save-form";
import { getConnection } from "@/lib/google";
import { syncFromGoogle } from "@/lib/booking";
import { getSession } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import { dayKey } from "@/lib/slots";
import { adminClient } from "@/lib/supabase/admin";
import { canRetry, type Booking } from "@/lib/types";
import { dateOf, timeOf } from "@/lib/when";
import { cancelBooking, retrySync } from "./actions";

export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const past = (await searchParams).show === "past";
  const { supabase, workspaceId, page } = await getSession();
  let trouble: string | null = null;
  const admin = adminClient();
  const c = await getConnection(admin, workspaceId);
  if (c?.last_error) trouble = c.last_error;
  else if (c?.two_way) {
    try {
      await syncFromGoogle(admin, c);
    } catch {
      trouble = "Couldn't check Google Calendar just now. If this stays, open Integrations and connect again.";
    }
  }
  const now = new Date().toISOString();
  const q = supabase.from("bookings").select("*");
  const { data, error } = past
    ? await q.or(`ends_at.lte.${now},status.eq.cancelled`).order("starts_at", { ascending: false }).limit(100)
    : await q.gt("ends_at", now).eq("status", "booked").order("starts_at").limit(500);
  if (error) throw new Error(error.message);
  const list = data as Booking[];
  const days = new Map<string, Booking[]>();
  for (const b of list) {
    const k = dayKey(Date.parse(b.starts_at), page.tz);
    days.set(k, [...(days.get(k) ?? []), b]);
  }
  return (
    <>
      <div className="row sp head">
        <h1>{past ? "Past and cancelled" : list.length === 1 ? "1 upcoming booking" : `${list.length} upcoming bookings`}</h1>
        <div className="row"><Link className="btn pri" href="/add">Add a booking</Link><Link className="btn" href={past ? "/" : "/?show=past"}>{past ? "Upcoming" : "Past and cancelled"}</Link><a className="btn" href="/bookings.csv">Download CSV</a></div>
      </div>
      <div className="stack">
        {trouble && <p className="err" role="alert">{trouble}</p>}
        {!past && (page.is_open ? <CopyLink url={`${await siteUrl()}/b/${page.slug}`} /> : <p className="card pad">Your booking page is closed to the public. You can still add bookings yourself. To let clients book, check your <Link href="/services">services</Link> and <Link href="/hours">hours</Link>, then <Link href="/settings">open it in Settings</Link>.</p>)}
        <div className="card pad">
          {!list.length && <p>{past ? "Nothing here yet." : "Nothing booked yet. New bookings show up here with the client's answers."}</p>}
          {[...days.values()].map((d) => (
            <section className="day" key={d[0].id}>
              <h3>{dateOf(d[0].starts_at, page.tz)}</h3>
              <div>
                {d.map((b) => (
                  <article className={b.status === "cancelled" ? "bk off" : "bk"} key={b.id}>
                    <div className="row sp">
                      <span><time dateTime={b.starts_at}>{timeOf(b.starts_at, page.tz)}</time> <span className="meta">to {timeOf(b.ends_at, page.tz)}{b.status === "cancelled" && ", cancelled"}</span></span>
                      {!past && <ActionButton action={cancelBooking} id={b.id} label="Cancel booking" ask={`Cancel ${b.name}?`} />}
                    </div>
                    <span><strong>{b.name}</strong>, {b.service_name}</span>
                    <span className="meta"><a href={`mailto:${b.email}`}>{b.email}</a>{b.meet_url ? <>, <a href={b.meet_url}>{b.place}</a></> : b.place && `, ${b.place}`}{!past && <>, <a href={`/manage/${b.manage_token}?do=move`}>reschedule</a></>}</span>
                    {b.sync_error && <span className="row"><span className="err">{b.sync_error}</span>{canRetry(b.sync_error) && b.status === "booked" && <ActionButton action={retrySync} id={b.id} label="Try again" />}</span>}
                    {b.reminder_error && <span className="err">{b.reminder_error}</span>}
                    {b.answers.some((a) => a.value) && <dl>{b.answers.filter((a) => a.value).map((a) => <div key={a.label} style={{ display: "contents" }}><dt>{a.label}</dt><dd>{a.value}</dd></div>)}</dl>}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
