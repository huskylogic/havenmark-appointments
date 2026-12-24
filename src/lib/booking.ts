import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addEvent, busyTimes, getConnection, moveEvent, removeEvent } from "./google";
import { MIN, openSlots, without, type Span } from "./slots";
import { siteUrl } from "./site";
import type { Booking, BookingPage, Service } from "./types";

const span = (b: { starts_at: string; ends_at: string }): Span => ({ start: Date.parse(b.starts_at), end: Date.parse(b.ends_at) });
export const newToken = () => randomBytes(24).toString("hex");

/** Open times for a service, from working hours, bookings and Google Calendar. Null when Google can't be checked. */
export async function availability(admin: SupabaseClient, page: BookingPage, minutes: number, moving?: Booking): Promise<number[] | null> {
  const now = Date.now();
  const to = now + (page.ahead_days + 2) * 86_400_000;
  const [{ data, error }, busy] = await Promise.all([
    admin.from("bookings").select("id, starts_at, ends_at").eq("workspace_id", page.workspace_id).eq("status", "booked").gt("ends_at", new Date(now - 86_400_000).toISOString()).limit(1000),
    getConnection(admin, page.workspace_id)
      .then((c) => (c ? busyTimes(admin, c, now, to) : []))
      .catch(() => null),
  ]);
  if (error) throw new Error(error.message);
  if (busy === null) return null;
  const booked = (data ?? []).filter((b) => b.id !== moving?.id).map(span);
  return openSlots({ minutes, rules: page, booked, busy: moving ? without(busy, span(moving)) : busy, now });
}

export type Outcome = { ok: true; token: string } | { ok: false; error: string; pick?: boolean };
const TAKEN = { ok: false, pick: true, error: "That time was just taken. Please pick another." } as const;
const DOWN = { ok: false, error: "We can't check the calendar right now. Please try again in a few minutes." } as const;

export async function book(admin: SupabaseClient, page: BookingPage, service: Service, v: { at: number; name: string; email: string; tz: string; answers: Booking["answers"] }): Promise<Outcome> {
  // Slows down junk bookings. The invitation goes to whatever address was typed, so this matters.
  const ws = page.workspace_id;
  const now = new Date();
  const [mine, recent] = await Promise.all([
    admin.from("bookings").select("id", { count: "exact", head: true }).eq("workspace_id", ws).eq("status", "booked").eq("email", v.email).gt("starts_at", now.toISOString()),
    admin.from("bookings").select("id", { count: "exact", head: true }).eq("workspace_id", ws).eq("is_sample", false).gt("created_at", new Date(now.getTime() - 3600_000).toISOString()),
  ]);
  if ((mine.count ?? 0) >= 3) return { ok: false, error: "You already have three appointments coming up. Please change one of those, or contact us." };
  if ((recent.count ?? 0) >= 20) return { ok: false, error: "We're getting a lot of bookings right now. Please try again in an hour." };

  const slots = await availability(admin, page, service.minutes);
  if (!slots) return DOWN;
  if (!slots.includes(v.at)) return TAKEN;
  const row = {
    workspace_id: ws,
    service_id: service.id,
    service_name: service.name,
    place: service.place,
    starts_at: new Date(v.at).toISOString(),
    ends_at: new Date(v.at + service.minutes * MIN).toISOString(),
    name: v.name,
    email: v.email,
    answers: v.answers,
    visitor_tz: v.tz,
    manage_token: newToken(),
  };
  const { data, error } = await admin.from("bookings").insert(row).select("*").single<Booking>();
  if (error?.code === "23P01") return TAKEN; // the database's double-booking guard
  if (error || !data) throw new Error(error?.message ?? "Couldn't save the booking.");
  await putOnCalendar(admin, data, service.meet);
  return { ok: true, token: data.manage_token };
}

/** The booking stands even if Google fails: the owner sees a note and can try again. */
export async function putOnCalendar(admin: SupabaseClient, b: Booking, meet: boolean) {
  let patch: Partial<Booking>;
  try {
    const c = await getConnection(admin, b.workspace_id);
    if (!c) return;
    patch = await addEvent(admin, c, b, meet, await siteUrl());
  } catch {
    patch = { sync_error: "Not on Google Calendar yet." };
  }
  await admin.from("bookings").update(patch).eq("id", b.id).eq("workspace_id", b.workspace_id);
}

export async function move(admin: SupabaseClient, page: BookingPage, b: Booking, at: number): Promise<Outcome> {
  const length = Date.parse(b.ends_at) - Date.parse(b.starts_at);
  const slots = await availability(admin, page, length / MIN, b);
  if (!slots) return DOWN;
  if (!slots.includes(at)) return TAKEN;
  const next = { starts_at: new Date(at).toISOString(), ends_at: new Date(at + length).toISOString() };
  const { error } = await admin.from("bookings").update(next).eq("id", b.id).eq("workspace_id", b.workspace_id).eq("status", "booked");
  if (error?.code === "23P01") return TAKEN;
  if (error) throw new Error(error.message);
  await tellGoogle(admin, { ...b, ...next }, moveEvent);
  return { ok: true, token: b.manage_token };
}

export async function cancel(admin: SupabaseClient, b: Booking) {
  const { error } = await admin.from("bookings").update({ status: "cancelled" }).eq("id", b.id).eq("workspace_id", b.workspace_id);
  if (error) throw new Error(error.message);
  await tellGoogle(admin, b, removeEvent);
}

async function tellGoogle(admin: SupabaseClient, b: Booking, act: typeof moveEvent) {
  if (!b.google_event_id) return;
  let sync_error: string | null = null;
  try {
    const c = await getConnection(admin, b.workspace_id);
    if (c) await act(admin, c, b);
    else sync_error = "Google Calendar still has the old details, because it's disconnected.";
  } catch {
    sync_error = "Google Calendar still has the old details. Please fix it there.";
  }
  await admin.from("bookings").update({ sync_error }).eq("id", b.id).eq("workspace_id", b.workspace_id);
}
