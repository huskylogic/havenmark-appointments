// What the public pages can do. They post to plain addresses, not server actions, so a page
// that was already open keeps working after an update is published.
import "server-only";
import { book, cancel, move } from "@/lib/booking";
import { canChange, findByToken } from "@/lib/find-booking";
import { isEmail, readAnswers } from "@/lib/forms";
import { isTimeZone } from "@/lib/slots";
import { adminClient } from "@/lib/supabase/admin";
import type { BookingPage, PublicResult, Service } from "@/lib/types";

const WRONG = "Something went wrong on our side. Please try again.";

const zone = (fd: FormData, fallback: string) => {
  const tz = String(fd.get("tz") ?? "");
  return tz.length < 60 && isTimeZone(tz) ? tz : fallback;
};

export async function bookTime(slug: string, serviceId: string, fd: FormData): Promise<PublicResult> {
  if (fd.get("website")) return { error: WRONG }; // only a bot fills the hidden box
  const name = String(fd.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!name) return { field: "name", error: "Please add your name." };
  if (!isEmail(email)) return { field: "email", error: "Please check the email address." };
  const admin = adminClient();
  const { data: page } = await admin.from("booking_pages").select("*").eq("slug", slug).eq("is_open", true).maybeSingle<BookingPage>();
  if (!page) return { error: "Online booking is closed right now." };
  const { data: service } = await admin.from("services").select("*").eq("id", serviceId).eq("workspace_id", page.workspace_id).maybeSingle<Service>();
  if (!service) return { error: "That service is no longer offered. Please reload the page." };
  const a = readAnswers(service.questions, (n) => fd.get(n));
  if (!a.ok) return { field: a.field, error: a.error };
  let r;
  try {
    r = await book(admin, page, service, { at: Number(fd.get("at")), name, email, tz: zone(fd, page.tz), answers: a.answers });
  } catch (e) {
    console.error("Booking failed:", e instanceof Error ? e.message : e);
    return { error: WRONG };
  }
  if (!r.ok) return { error: r.error, pick: r.pick };
  return { token: r.token };
}

export async function moveTime(token: string, fd: FormData): Promise<PublicResult> {
  const f = await findByToken(token);
  if (!f || !canChange(f.booking)) return { error: "This appointment can't be changed anymore." };
  let r;
  try {
    r = await move(f.admin, f.page, f.booking, Number(fd.get("at")));
    if (r.ok) await f.admin.from("bookings").update({ visitor_tz: zone(fd, f.booking.visitor_tz) }).eq("id", f.booking.id);
  } catch (e) {
    console.error("Move failed:", e instanceof Error ? e.message : e);
    return { error: WRONG };
  }
  if (!r.ok) return { error: r.error, pick: r.pick };
  return { token };
}

export async function cancelTime(token: string) {
  const f = await findByToken(token);
  if (f && canChange(f.booking)) await cancel(f.admin, f.booking);
}
