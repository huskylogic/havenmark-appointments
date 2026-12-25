import Link from "next/link";
import AddBooking from "@/components/add-booking";
import { getSession } from "@/lib/session";
import { dayKey } from "@/lib/slots";
import type { Service } from "@/lib/types";
import { zoneName } from "@/lib/when";

export default async function AddPage() {
  const { supabase, page, isDemo } = await getSession();
  const { data, error } = await supabase.from("services").select("*").order("position");
  if (error) throw new Error(error.message);
  return (
    <>
      <div className="row sp head">
        <div><h1>Add a booking</h1><p className="meta">Any time works here, even outside your hours or while your page is closed.</p></div>
        <Link className="btn" href="/">Back to bookings</Link>
      </div>
      {data.length ? <AddBooking services={data as Service[]} today={dayKey(new Date().getTime(), page.tz)} zone={zoneName(page.tz)} demo={isDemo} /> : <p className="card pad">Add a <Link href="/services">service</Link> first.</p>}
    </>
  );
}
