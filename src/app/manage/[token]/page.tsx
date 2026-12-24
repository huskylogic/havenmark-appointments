import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import MoveFlow from "@/components/move-flow";
import { availability } from "@/lib/booking";
import { canChange, findByToken } from "@/lib/find-booking";
import { getConnection } from "@/lib/google";
import { whenOf } from "@/lib/when";
import { cancelTime, moveTime } from "../../b/[slug]/actions";

export const metadata: Metadata = { title: "Your appointment", robots: { index: false, follow: false } };

export default async function ManagePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ do?: string }> }) {
  const { token } = await params;
  const step = (await searchParams).do;
  const f = await findByToken(token);
  if (!f) notFound();
  const { admin, booking: b, page } = f;
  const here = `/manage/${token}`;
  const open = canChange(b);
  const slots = open && step === "move" ? await availability(admin, page, (Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 60_000, b) : undefined;
  // Only promise an email when Google really sent one.
  const invited = !!b.google_event_id && !!(await getConnection(admin, b.workspace_id).catch(() => null))?.invite_client;
  return (
    <div className="public">
      <div className="pg" style={{ "--ac": page.accent } as React.CSSProperties}>
        <div className="hd"><h1>{page.title}</h1></div>
        {slots !== undefined ? (
          <>
            <div className="f stack" style={{ paddingBottom: 0 }}><h2>Pick a new time</h2><p>Your {b.service_name.toLowerCase()} is now {whenOf(b.starts_at, b.visitor_tz)}. <Link href={here}>Keep that time</Link></p></div>
            {slots ? <MoveFlow slots={slots} businessTz={page.tz} action={moveTime.bind(null, token)} /> : <p className="f">We can&apos;t check the calendar right now. Please try again in a few minutes.</p>}
          </>
        ) : (
          <div className="f stack">
            <h2>{b.status === "cancelled" ? "This appointment is cancelled" : open ? `You're booked, ${b.name.split(" ")[0]}` : "This appointment has passed"}</h2>
            <p>{b.service_name}<br /><strong>{whenOf(b.starts_at, b.visitor_tz)}</strong>{b.place && !b.meet_url && <><br />{b.place}</>}</p>
            {b.meet_url && b.status === "booked" && <p>Join with Google Meet: <a href={b.meet_url}>{b.meet_url}</a></p>}
            {open && <p className="meta">{invited ? `A calendar invitation is on its way to ${b.email}.` : "Save this page's address. It's how you change or cancel your appointment."}</p>}
            {open && step === "cancel" ? (
              <div className="row"><span>Cancel this appointment?</span><form action={cancelTime.bind(null, token)}><button className="btn pri">Yes, cancel it</button></form><Link className="btn" href={here}>Keep it</Link></div>
            ) : open ? (
              <div className="row"><Link className="btn" href={`${here}?do=move`}>Reschedule</Link><Link className="btn" href={`${here}?do=cancel`}>Cancel appointment</Link></div>
            ) : null}
            {page.is_open && <p><Link href={`/b/${page.slug}`}>Book another time</Link></p>}
          </div>
        )}
      </div>
      <p className="by">Booking by Havenmark Appointments</p>
    </div>
  );
}
