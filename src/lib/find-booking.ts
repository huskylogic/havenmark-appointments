import "server-only";
import { adminClient } from "./supabase/admin";
import type { Booking, BookingPage } from "./types";

/** The secret in the link is the client's key to this one booking. */
export async function findByToken(token: string) {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const admin = adminClient();
  const { data: booking } = await admin.from("bookings").select("*").eq("manage_token", token).maybeSingle<Booking>();
  if (!booking) return null;
  const { data: page } = await admin.from("booking_pages").select("*").eq("workspace_id", booking.workspace_id).single<BookingPage>();
  return page ? { admin, booking, page } : null;
}
export const canChange = (b: Booking) => b.status === "booked" && Date.parse(b.starts_at) > Date.now();
