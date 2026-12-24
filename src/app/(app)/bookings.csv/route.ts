import { csvCell } from "@/lib/forms";
import { getSession } from "@/lib/session";
import type { Booking } from "@/lib/types";

export async function GET() {
  const { supabase, page } = await getSession();
  const { data, error } = await supabase.from("bookings").select("*").order("starts_at").limit(1000);
  if (error) return new Response("Couldn't load bookings.", { status: 500 });
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: page.tz });
  const time = new Intl.DateTimeFormat("en-US", { timeZone: page.tz, hour: "numeric", minute: "2-digit" });
  const rows = (data as Booking[]).map((b) => [day.format(new Date(b.starts_at)), time.format(new Date(b.starts_at)).replace(/\u202f/g, " "), b.service_name, b.name, b.email, b.status, b.answers.map((a) => `${a.label}: ${a.value}`).join(" | ")]);
  const csv = "\ufeff" + [["Date", "Time", "Service", "Name", "Email", "Status", "Answers"], ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="bookings.csv"', "Cache-Control": "no-store" } });
}
