import Link from "next/link";
import AddBooking from "@/components/add-booking";
import ServiceList from "@/components/service-list";
import { availability } from "@/lib/booking";
import { getSession } from "@/lib/session";
import { dayKey } from "@/lib/slots";
import { adminClient } from "@/lib/supabase/admin";
import { placeOf, type Service } from "@/lib/types";

export default async function AddPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { s } = await searchParams;
  const { supabase, page, isDemo } = await getSession();
  const { data, error } = await supabase.from("services").select("*").order("position");
  if (error) throw new Error(error.message);
  const services = data as Service[];
  const service = services.find((x) => x.id === s) ?? services[0];
  // The notice period is for clients. The owner can book someone in for later today.
  const slots = service ? await availability(adminClient(), { ...page, notice_hours: 0 }, service.minutes) : null;
  return (
    <>
      <div className="row sp head">
        <div><h1>Add a booking</h1><p className="meta">Your clients&apos; view, with your open times. You can also book for later today, or while your page is closed.</p></div>
        <Link className="btn" href="/">Back to bookings</Link>
      </div>
      {!service ? <p className="card pad">Add a <Link href="/services">service</Link> first.</p> : (
        <div className="pg" style={{ "--ac": page.accent } as React.CSSProperties}>
          <div className="hd"><h2>{page.title}</h2>{page.intro && <p>{page.intro}</p>}</div>
          <AddBooking
            key={service.id}
            slots={slots}
            businessTz={page.tz}
            service={{ id: service.id, name: service.name, minutes: service.minutes, place: placeOf(service), questions: service.questions }}
            today={dayKey(new Date().getTime(), page.tz)}
            demo={isDemo}
            side={<ServiceList services={services} current={service.id} path="/add" />}
          />
        </div>
      )}
    </>
  );
}
