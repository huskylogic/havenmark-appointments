"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { arrange, bookAsOwner, cancel, newToken } from "@/lib/booking";
import { cleanQuestions, isEmail, readAnswers, readHours } from "@/lib/forms";
import { disconnect, getConnection, listCalendars } from "@/lib/google";
import { SAMPLES } from "@/lib/samples";
import { getSession } from "@/lib/session";
import { MIN, dayKey, isTimeZone, minutesOf, openSlots, toUtc, type Span } from "@/lib/slots";
import { adminClient } from "@/lib/supabase/admin";
import { ACCENTS, canRetry, type Booking, type Service, type Video } from "@/lib/types";
import { disconnectZoom, getZoom } from "@/lib/zoom";

export type Saved = { ok?: string; error?: string; warning?: string };
const done = (ok: string): Saved => {
  revalidatePath("/", "layout");
  return { ok };
};
const fail = (error: string): Saved => ({ error });
const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const int = (fd: FormData, k: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(fd.get(k)) || 0)));

export async function signOut() {
  const { supabase } = await getSession();
  await supabase.auth.signOut();
  redirect("/login");
}

/** Read through the signed-in person's own access, so nobody can reach another business's booking. */
async function ownBooking(id: string) {
  const { supabase } = await getSession();
  const { data } = await supabase.from("bookings").select("*").eq("id", id).maybeSingle<Booking>();
  return data;
}
export async function cancelBooking(_: Saved, fd: FormData): Promise<Saved> {
  const b = await ownBooking(str(fd, "id"));
  if (!b) return fail("That booking is no longer here.");
  await cancel(adminClient(), b);
  return done("Booking cancelled.");
}
export async function retrySync(_: Saved, fd: FormData): Promise<Saved> {
  const b = await ownBooking(str(fd, "id"));
  if (!b || b.status !== "booked" || !canRetry(b.sync_error)) return fail("Nothing to redo.");
  const { supabase } = await getSession();
  const { data: s } = b.service_id ? await supabase.from("services").select("video").eq("id", b.service_id).maybeSingle() : { data: null };
  await arrange(adminClient(), b, (s?.video as Video) ?? "none");
  return done("Tried again.");
}

export async function addBooking(_: Saved, fd: FormData): Promise<Saved> {
  const { supabase, page } = await getSession();
  const { data: service } = await supabase.from("services").select("*").eq("id", str(fd, "service")).maybeSingle<Service>();
  if (!service) return fail("Pick a service.");
  // An open time from the calendar, or a date and time the owner typed.
  let at: number | null = Number(fd.get("at"));
  if (!at) {
    const day = str(fd, "day");
    const time = str(fd, "time");
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !/^\d\d:\d\d$/.test(time)) return fail("Pick a date and time.");
    at = toUtc(day, minutesOf(time), page.tz);
  }
  if (at === null || !Number.isSafeInteger(at) || at > Date.now() + 5 * 366 * 86_400_000) return fail("That time doesn't exist on that day. Pick another.");
  if (at <= Date.now()) return fail("That time has already passed.");
  const name = str(fd, "name", 120).replace(/\s+/g, " ");
  const email = str(fd, "email", 254).toLowerCase();
  if (!name) return fail("Add the client's name.");
  if (!isEmail(email)) return fail("Check the client's email address.");
  const tz = str(fd, "tz", 60);
  // The owner may not know every answer yet, so none are required here.
  const a = readAnswers(service.questions.map((q) => ({ ...q, required: false })), (n) => fd.get(n));
  if (!a.ok) return fail(a.error);
  const r = await bookAsOwner(adminClient(), page, service, { at, name, email, tz: isTimeZone(tz) ? tz : page.tz, answers: a.answers }, fd.get("anyway") === "on");
  if (!r.ok) return { error: r.error, warning: r.warning };
  revalidatePath("/", "layout");
  redirect("/");
}

export async function saveService(_: Saved, fd: FormData): Promise<Saved> {
  const { supabase, workspaceId, zoom } = await getSession();
  const id = str(fd, "id");
  const name = str(fd, "name", 120);
  if (!name) return fail("Give the service a name.");
  let raw: unknown = [];
  try {
    raw = JSON.parse(String(fd.get("questions") ?? "[]"));
  } catch {}
  const questions = cleanQuestions(raw);
  if (Array.isArray(raw) && questions.length !== raw.length) return fail("Every question needs wording, and every “Pick one” question needs choices.");
  const video = (zoom ? ["meet", "zoom"] : ["meet"]).includes(str(fd, "video")) ? str(fd, "video") : "none";
  const row = { name, description: str(fd, "description", 300), minutes: int(fd, "minutes", 5, 480), travel_min: video === "none" ? int(fd, "travel_min", 0, 240) : 0, place: str(fd, "place"), video, questions };
  if (id) {
    const { error } = await supabase.from("services").update(row).eq("id", id);
    return error ? fail(error.message) : done("Saved.");
  }
  const { count } = await supabase.from("services").select("id", { count: "exact", head: true });
  const { error } = await supabase.from("services").insert({ ...row, workspace_id: workspaceId, position: count ?? 0 });
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  redirect("/services");
}
export async function deleteService(_: Saved, fd: FormData): Promise<Saved> {
  const { supabase } = await getSession();
  const { error } = await supabase.from("services").delete().eq("id", str(fd, "id"));
  return error ? fail(error.message) : done("Service deleted. Its bookings are kept.");
}

export async function saveHours(_: Saved, fd: FormData): Promise<Saved> {
  const { supabase, workspaceId } = await getSession();
  const hours = readHours((n) => fd.get(n));
  if (typeof hours === "string") return fail(hours);
  const tz = str(fd, "tz");
  if (!isTimeZone(tz)) return fail("Pick a time zone.");
  const days_off = [...new Set(str(fd, "days_off", 4000).split(","))].filter((d) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d))).sort();
  const { error } = await supabase
    .from("booking_pages")
    .update({ hours, tz, days_off, buffer_min: int(fd, "buffer_min", 0, 240), notice_hours: int(fd, "notice_hours", 0, 720), ahead_days: int(fd, "ahead_days", 1, 180), max_per_day: int(fd, "max_per_day", 0, 50) })
    .eq("workspace_id", workspaceId);
  return error ? fail(error.message) : done("Saved.");
}

export async function savePage(_: Saved, fd: FormData): Promise<Saved> {
  const { supabase, workspaceId } = await getSession();
  const title = str(fd, "title", 120);
  const slug = str(fd, "slug", 40).toLowerCase();
  const accent = str(fd, "accent");
  if (!title) return fail("Add your business name.");
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) return fail("The link can use letters, numbers and dashes, 3 to 40 characters.");
  if (!ACCENTS.includes(accent)) return fail("Pick a color.");
  const { error } = await supabase.from("booking_pages").update({ title, slug, accent, intro: str(fd, "intro", 600), is_open: fd.get("is_open") === "on" }).eq("workspace_id", workspaceId);
  if (error?.code === "23505") return fail("Someone else is using that link. Try another.");
  if (error) return fail(error.message);
  await supabase.from("workspaces").update({ name: title }).eq("id", workspaceId);
  return done("Saved.");
}

export async function saveGoogle(_: Saved, fd: FormData): Promise<Saved> {
  const { workspaceId } = await getSession();
  const admin = adminClient();
  const c = await getConnection(admin, workspaceId);
  if (!c) return fail("Google Calendar isn't connected.");
  const list = await listCalendars(admin, c).catch(() => null);
  if (!list) return fail("Couldn't reach Google. Try again in a minute.");
  const add = str(fd, "add_to", 300);
  if (!list.some((x) => x.id === add && x.owned)) return fail("Pick a calendar you own for new bookings.");
  const check = fd.getAll("check").map(String).filter((id) => list.some((x) => x.id === id)).slice(0, 50);
  const { error } = await admin
    .from("google_connections")
    .update({ check_calendars: check, add_to_calendar: add, invite_client: fd.get("invite") === "on", include_answers: fd.get("answers") === "on", two_way: fd.get("two_way") === "on" })
    .eq("workspace_id", workspaceId);
  return error ? fail(error.message) : done("Saved.");
}
export async function disconnectGoogle(): Promise<Saved> {
  const { workspaceId } = await getSession();
  const admin = adminClient();
  const c = await getConnection(admin, workspaceId);
  if (c) await disconnect(admin, c);
  return done("Google Calendar disconnected. Events already there were left alone.");
}

export async function disconnectZoomAction(): Promise<Saved> {
  const { workspaceId } = await getSession();
  const admin = adminClient();
  const z = await getZoom(admin, workspaceId);
  if (z) await disconnectZoom(admin, z);
  return done("Zoom disconnected. Meetings already made were left alone.");
}

export async function saveReminders(_: Saved, fd: FormData): Promise<Saved> {
  const { supabase, workspaceId } = await getSession();
  const reply_to = str(fd, "reply_to", 254).toLowerCase();
  if (!isEmail(reply_to)) return fail("Add the email address that clients' replies should go to.");
  const { error } = await supabase.from("booking_pages").update({ remind_day: fd.get("remind_day") === "on", remind_hour: fd.get("remind_hour") === "on", reply_to }).eq("workspace_id", workspaceId);
  return error ? fail(error.message) : done("Saved.");
}

/** Fills a demo login with a made-up business. Refuses when the account has real bookings or a calendar. */
export async function loadSample(_: Saved, fd: FormData): Promise<Saved> {
  const s = SAMPLES[str(fd, "sample")];
  if (!s) return fail("Pick a sample business.");
  const { supabase, workspaceId, isDemo, page } = await getSession();
  if (!isDemo) {
    const { count } = await supabase.from("bookings").select("id", { count: "exact", head: true });
    if (count) return fail("This account has real bookings, so sample data can't be loaded here. Use a separate demo login.");
    if (await getConnection(adminClient(), workspaceId)) return fail("Disconnect Google Calendar first, or use a separate demo login.");
  }
  const check = (e: { message: string } | null) => {
    if (e) throw new Error(e.message);
  };
  check((await supabase.from("workspaces").update({ is_demo: true, name: s.title }).eq("id", workspaceId)).error);
  check((await supabase.from("bookings").delete().eq("workspace_id", workspaceId)).error);
  check((await supabase.from("services").delete().eq("workspace_id", workspaceId)).error);
  const rules = { tz: page.tz, hours: s.hours, buffer_min: s.buffer_min, notice_hours: s.notice_hours, ahead_days: 60, max_per_day: s.max_per_day, days_off: [] };
  check((await supabase.from("booking_pages").update({ ...rules, title: s.title, intro: s.intro, accent: s.accent, is_open: true }).eq("workspace_id", workspaceId)).error);
  const { data: made, error } = await supabase.from("services").insert(s.services.map((x, position) => ({ ...x, position, workspace_id: workspaceId }))).select("id, position");
  check(error);
  const booked: Span[] = [];
  const rows = [];
  for (const p of s.people) {
    const v = s.services[p.service];
    const days = new Map<string, number[]>();
    for (const t of openSlots({ minutes: v.minutes, rules, booked, now: Date.now() })) days.set(dayKey(t, page.tz), [...(days.get(dayKey(t, page.tz)) ?? []), t]);
    const open = [...days.values()][p.day] ?? [];
    const start = open[Math.min(p.slot, open.length - 1)];
    if (!start) continue;
    const end = start + v.minutes * MIN;
    booked.push({ start, end });
    rows.push({ workspace_id: workspaceId, service_id: made!.find((m) => m.position === p.service)!.id, service_name: v.name, place: v.place, starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString(), name: p.name, email: p.email, answers: v.questions.map((x, i) => ({ label: x.label, value: p.answers[i] ?? "" })), visitor_tz: page.tz, manage_token: newToken(), is_sample: true });
  }
  check((await supabase.from("bookings").insert(rows)).error);
  return done(`${s.title} is loaded.`);
}
