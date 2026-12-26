import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addEvent, busyTimes, getConnection, moveEvent, newTime, pullChanges, removeEvent, updateEvent } from "./google";
import { MIN, openSlots, without, type Span } from "./slots";
import { siteUrl } from "./site";
import { timeOf } from "./when";
import { placeOf, type Booking, type BookingPage, type GoogleConnection, type Service, type Video } from "./types";
import { addMeeting, getZoom, moveMeeting, removeMeeting } from "./zoom";

const span = (b: { starts_at: string; ends_at: string; travel_min: number }): Span => ({ start: Date.parse(b.starts_at), end: Date.parse(b.ends_at), travel: b.travel_min });
export const newToken = () => randomBytes(24).toString("hex");

/** Open times for a service, from working hours, bookings and Google Calendar. Null when Google can't be checked. */
export async function availability(admin: SupabaseClient, page: BookingPage, { minutes, travel_min }: Pick<Service, "minutes" | "travel_min">, moving?: Booking): Promise<number[] | null> {
  const now = Date.now();
  const to = now + (page.ahead_days + 2) * 86_400_000;
  const [{ data, error }, busy] = await Promise.all([
    admin.from("bookings").select("id, starts_at, ends_at, travel_min").eq("workspace_id", page.workspace_id).eq("status", "booked").gt("ends_at", new Date(now - 86_400_000).toISOString()).limit(1000),
    getConnection(admin, page.workspace_id)
      .then((c) => (c ? busyTimes(admin, c, now, to) : []))
      .catch(() => null),
  ]);
  if (error) throw new Error(error.message);
  if (busy === null) return null;
  const booked = (data ?? []).filter((b) => b.id !== moving?.id).map(span);
  return openSlots({ minutes, travel: travel_min, rules: page, booked, busy: moving ? without(busy, span(moving)) : busy, now });
}

export type Outcome = { ok: true; token: string } | { ok: false; error: string; pick?: boolean };
const TAKEN = { ok: false, pick: true, error: "That time was just taken. Please pick another." } as const;
const DOWN = { ok: false, error: "We can't check the calendar right now. Please try again in a few minutes." } as const;

export async function book(admin: SupabaseClient, page: BookingPage, service: Service, v: Details): Promise<Outcome> {
  // Slows down junk bookings. The invitation goes to whatever address was typed, so this matters.
  const ws = page.workspace_id;
  const now = new Date();
  const [mine, recent] = await Promise.all([
    admin.from("bookings").select("id", { count: "exact", head: true }).eq("workspace_id", ws).eq("status", "booked").eq("email", v.email).gt("starts_at", now.toISOString()),
    admin.from("bookings").select("id", { count: "exact", head: true }).eq("workspace_id", ws).eq("is_sample", false).gt("created_at", new Date(now.getTime() - 3600_000).toISOString()),
  ]);
  if ((mine.count ?? 0) >= 3) return { ok: false, error: "You already have three appointments coming up. Please change one of those, or contact us." };
  if ((recent.count ?? 0) >= 20) return { ok: false, error: "We're getting a lot of bookings right now. Please try again in an hour." };

  const slots = await availability(admin, page, service);
  if (!slots) return DOWN;
  if (!slots.includes(v.at)) return TAKEN;
  return save(admin, page, service, v);
}

type Details = { at: number; name: string; email: string; tz: string; answers: Booking["answers"] };
/** Saves the booking, then makes its video link and calendar event. */
async function save(admin: SupabaseClient, page: BookingPage, service: Service, v: Details): Promise<Outcome> {
  const row = {
    workspace_id: page.workspace_id,
    service_id: service.id,
    service_name: service.name,
    place: placeOf(service),
    starts_at: new Date(v.at).toISOString(),
    ends_at: new Date(v.at + service.minutes * MIN).toISOString(),
    travel_min: service.travel_min,
    name: v.name,
    email: v.email,
    answers: v.answers,
    visitor_tz: v.tz,
    manage_token: newToken(),
  };
  const { data, error } = await admin.from("bookings").insert(row).select("*").single<Booking>();
  if (error?.code === "23P01") return TAKEN; // the database's double-booking guard
  if (error || !data) throw new Error(error?.message ?? "Couldn't save the booking.");
  await arrange(admin, data, service.video);
  return { ok: true, token: data.manage_token };
}

/**
 * A booking the owner makes. Hours, notice and days off don't apply, and neither does a closed
 * page. A clash in Google Calendar is only a warning; a clash with another booking is refused.
 */
export async function bookAsOwner(admin: SupabaseClient, page: BookingPage, service: Service, v: Details, anyway: boolean): Promise<{ ok?: true; error?: string; warning?: string }> {
  const end = v.at + service.minutes * MIN;
  const { data: clash, error } = await admin.from("bookings").select("name, starts_at").eq("workspace_id", page.workspace_id).eq("status", "booked").lt("starts_at", new Date(end).toISOString()).gt("ends_at", new Date(v.at).toISOString()).limit(1);
  if (error) throw new Error(error.message);
  if (clash?.length) return { error: `${clash[0].name} is already booked at ${timeOf(clash[0].starts_at, page.tz)}. Pick another time, or move that booking first.` };
  if (!anyway) {
    try {
      const c = await getConnection(admin, page.workspace_id);
      const hit = c && (await busyTimes(admin, c, v.at, end)).find((b) => b.start < end && b.end > v.at);
      if (hit) return { warning: `Your calendar is busy from ${timeOf(hit.start, page.tz)} to ${timeOf(hit.end, page.tz)}.` };
    } catch {
      return { warning: "We couldn't check your Google Calendar for conflicts." };
    }
  }
  const r = await save(admin, page, service, v);
  return r.ok ? { ok: true } : { error: r.error };
}

/**
 * Makes the video link and the calendar event, whichever is still missing. The booking stands
 * even if Google or Zoom fails: the owner sees a note and can try again.
 */
export async function arrange(admin: SupabaseClient, b: Booking, video: Video) {
  const patch: Partial<Booking> = {};
  const notes: string[] = [];
  if (video === "zoom" && !b.meet_url) {
    try {
      const z = await getZoom(admin, b.workspace_id);
      if (z) Object.assign(patch, await addMeeting(admin, z, b));
      else notes.push("No Zoom link, because Zoom isn't connected.");
    } catch {
      notes.push("No Zoom link yet.");
    }
  }
  try {
    const c = await getConnection(admin, b.workspace_id);
    const now = { ...b, ...patch };
    if (c && !b.google_event_id) Object.assign(patch, await addEvent(admin, c, now, video === "meet", await siteUrl()));
    else if (c && patch.meet_url) await updateEvent(admin, c, now, await siteUrl());
    else if (!c && video === "meet") notes.push("No Google Meet link, because Google Calendar isn't connected.");
  } catch {
    notes.push(b.google_event_id ? "Google Calendar doesn't have the video link yet." : "Not on Google Calendar yet.");
  }
  await admin.from("bookings").update({ ...patch, sync_error: notes.join(" ") || null }).eq("id", b.id).eq("workspace_id", b.workspace_id);
}

export async function move(admin: SupabaseClient, page: BookingPage, b: Booking, at: number): Promise<Outcome> {
  const length = Date.parse(b.ends_at) - Date.parse(b.starts_at);
  const slots = await availability(admin, page, { minutes: length / MIN, travel_min: b.travel_min }, b);
  if (!slots) return DOWN;
  if (!slots.includes(at)) return TAKEN;
  const next = { starts_at: new Date(at).toISOString(), ends_at: new Date(at + length).toISOString(), ...newTime() };
  const { error } = await admin.from("bookings").update(next).eq("id", b.id).eq("workspace_id", b.workspace_id).eq("status", "booked");
  if (error?.code === "23P01") return TAKEN;
  if (error) throw new Error(error.message);
  await tellOthers(admin, { ...b, ...next });
  return { ok: true, token: b.manage_token };
}

export async function cancel(admin: SupabaseClient, b: Booking) {
  const { error } = await admin.from("bookings").update({ status: "cancelled" }).eq("id", b.id).eq("workspace_id", b.workspace_id);
  if (error) throw new Error(error.message);
  await tellOthers(admin, { ...b, status: "cancelled" });
}

async function zoomFollows(admin: SupabaseClient, b: Booking) {
  if (!b.zoom_meeting_id) return null;
  try {
    const z = await getZoom(admin, b.workspace_id);
    if (z) {
      await (b.status === "cancelled" ? removeMeeting : moveMeeting)(admin, z, b);
      return null;
    }
  } catch {}
  return "Zoom still has the old details. Please fix it there.";
}

/** Passes a new time or a cancellation on to Google Calendar and Zoom. */
async function tellOthers(admin: SupabaseClient, b: Booking) {
  const notes: (string | null)[] = [await zoomFollows(admin, b)];
  if (b.google_event_id) {
    try {
      const c = await getConnection(admin, b.workspace_id);
      if (c) await (b.status === "cancelled" ? removeEvent : moveEvent)(admin, c, b);
      else notes.push("Google Calendar still has the old details, because it's disconnected.");
    } catch {
      notes.push("Google Calendar still has the old details. Please fix it there.");
    }
  }
  await admin.from("bookings").update({ sync_error: notes.filter(Boolean).join(" ") || null }).eq("id", b.id).eq("workspace_id", b.workspace_id);
}

/** Picks up what the owner changed in Google Calendar, and keeps Zoom in step. */
export async function syncFromGoogle(admin: SupabaseClient, c: GoogleConnection) {
  for (const b of await pullChanges(admin, c)) {
    const note = await zoomFollows(admin, b);
    if (note) await admin.from("bookings").update({ sync_error: note }).eq("id", b.id).eq("workspace_id", b.workspace_id);
  }
}
