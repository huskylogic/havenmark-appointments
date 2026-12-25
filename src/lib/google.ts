import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open, seal } from "./secret-box";
import type { Span } from "./slots";
import type { Booking, GoogleConnection } from "./types";

const API = "https://www.googleapis.com/calendar/v3";
const TOKEN = "https://oauth2.googleapis.com/token";
// The least that works: list calendars, see busy times, and edit events on calendars the person owns.
export const SCOPES = ["calendar.calendarlist.readonly", "calendar.freebusy", "calendar.events.owned"].map((s) => `https://www.googleapis.com/auth/${s}`);

export const googleEnabled = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.TOKEN_KEY);

export function authorizeUrl(state: string, redirect: string) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    response_type: "code",
    scope: ["openid", "email", ...SCOPES].join(" "),
    redirect_uri: redirect,
    state,
    access_type: "offline",
    prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

type Tokens = { access_token: string; refresh_token?: string; expires_in?: number; id_token?: string; scope?: string };
class SignInEnded extends Error {}
export class GoogleError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function tokenRequest(body: Record<string, string>): Promise<Tokens> {
  const res = await fetch(TOKEN, {
    method: "POST",
    body: new URLSearchParams({ ...body, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET! }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const json = (await res.json().catch(() => ({}))) as Tokens & { error?: string };
  if (json.error === "invalid_grant") throw new SignInEnded("Google ended the connection.");
  if (!res.ok || !json.access_token) throw new Error(`Google sign-in failed (${res.status}).`);
  return json;
}

const expiry = (t: Tokens) => new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString();

/** Finishes connecting. Returns "scopes" when the person left a permission box unticked. */
export async function connect(admin: SupabaseClient, workspaceId: string, code: string, redirect: string) {
  const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirect });
  const granted = (t.scope ?? "").split(" ");
  if (!t.refresh_token || SCOPES.some((s) => !granted.includes(s))) return "scopes" as const;
  let email: string | null = null;
  try {
    email = JSON.parse(Buffer.from(t.id_token!.split(".")[1], "base64url").toString()).email ?? null;
  } catch {}
  const { data: old } = await admin.from("google_connections").select("account_email").eq("workspace_id", workspaceId).maybeSingle();
  const row = {
    workspace_id: workspaceId,
    account_email: email,
    access_token: seal(t.access_token, workspaceId),
    refresh_token: seal(t.refresh_token, workspaceId),
    expires_at: expiry(t),
    last_error: null,
    // A different Google account has different calendars, so start its choices fresh.
    ...(old?.account_email === email ? {} : { check_calendars: ["primary"], add_to_calendar: "primary" }),
  };
  const { error } = await admin.from("google_connections").upsert(row, { onConflict: "workspace_id" });
  if (error) throw new Error(error.message);
  return "connected" as const;
}

export async function getConnection(admin: SupabaseClient, workspaceId: string) {
  if (!googleEnabled()) return null;
  const { data, error } = await admin.from("google_connections").select("*").eq("workspace_id", workspaceId).maybeSingle<GoogleConnection>();
  if (error) throw new Error(error.message);
  return data;
}

async function accessToken(admin: SupabaseClient, c: GoogleConnection) {
  if (Date.parse(c.expires_at) > Date.now() + 120_000) return open(c.access_token, c.workspace_id);
  try {
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: open(c.refresh_token, c.workspace_id) });
    const patch = { access_token: seal(t.access_token, c.workspace_id), expires_at: expiry(t), last_error: null, ...(t.refresh_token ? { refresh_token: seal(t.refresh_token, c.workspace_id) } : {}) };
    await admin.from("google_connections").update(patch).eq("workspace_id", c.workspace_id);
    Object.assign(c, patch);
    return t.access_token;
  } catch (e) {
    if (e instanceof SignInEnded) await admin.from("google_connections").update({ last_error: "Google ended the connection. Connect again to reopen online booking." }).eq("workspace_id", c.workspace_id);
    throw e;
  }
}

async function call<T>(admin: SupabaseClient, c: GoogleConnection, method: string, path: string, body?: unknown): Promise<T> {
  const token = await accessToken(admin, c);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return (res.status === 204 ? null : await res.json()) as T;
    // Retry reads once when Google is busy. Never repeat a write: it could invite the client twice.
    if ((res.status === 429 || res.status >= 500) && attempt === 0 && (method === "GET" || path === "/freeBusy")) {
      await new Promise((r) => setTimeout(r, 500));
      continue;
    }
    const err = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new GoogleError(res.status, err?.error?.message ?? `Google Calendar answered ${res.status}.`);
  }
}

export type Calendar = { id: string; name: string; primary: boolean; owned: boolean };
export async function listCalendars(admin: SupabaseClient, c: GoogleConnection): Promise<Calendar[]> {
  const r = await call<{ items?: { id: string; summary?: string; summaryOverride?: string; primary?: boolean; accessRole?: string }[] }>(admin, c, "GET", "/users/me/calendarList?maxResults=250");
  return (r.items ?? [])
    .map((x) => ({ id: x.primary ? "primary" : x.id, name: x.summaryOverride ?? x.summary ?? x.id, primary: !!x.primary, owned: x.accessRole === "owner" }))
    .sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name));
}

/** Busy times on the chosen calendars. Throws if any calendar can't be read, so nobody books over it. */
export async function busyTimes(admin: SupabaseClient, c: GoogleConnection, from: number, to: number): Promise<Span[]> {
  if (!c.check_calendars.length) return [];
  const out: Span[] = [];
  const chunk = 45 * 86_400_000;
  for (let s = from; s < to; s += chunk) {
    const r = await call<{ calendars: Record<string, { busy?: { start: string; end: string }[]; errors?: { reason: string }[] }> }>(admin, c, "POST", "/freeBusy", {
      timeMin: new Date(s).toISOString(),
      timeMax: new Date(Math.min(s + chunk, to)).toISOString(),
      items: c.check_calendars.map((id) => ({ id })),
    });
    for (const cal of Object.values(r.calendars)) {
      if (cal.errors?.length) throw new Error("One of the calendars couldn't be read.");
      for (const b of cal.busy ?? []) out.push({ start: Date.parse(b.start), end: Date.parse(b.end) });
    }
  }
  return out;
}

const cal = (id: string) => `/calendars/${encodeURIComponent(id)}/events`;
const notify = (c: GoogleConnection) => `sendUpdates=${c.invite_client ? "all" : "none"}`;

function details(c: GoogleConnection, b: Booking, site: string) {
  const answers = c.include_answers ? b.answers.filter((a) => a.value).map((a) => `${a.label}\n${a.value}`).join("\n\n") : "";
  return {
    // Google shows descriptions as HTML, so what a visitor typed is escaped first.
    description: [b.meet_url && `Join: ${b.meet_url}`, answers, `Reschedule or cancel: ${site}/manage/${b.manage_token}`].filter(Boolean).join("\n\n").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"),
    location: b.meet_url || b.place || undefined,
  };
}
/** Puts a booking on the calendar. With invitations on, Google emails the client for us. */
export async function addEvent(admin: SupabaseClient, c: GoogleConnection, b: Booking, meet: boolean, site: string) {
  const ev = await call<{ id: string; hangoutLink?: string }>(admin, c, "POST", `${cal(c.add_to_calendar)}?${notify(c)}&conferenceDataVersion=1`, {
    summary: `${b.service_name}: ${b.name}`,
    ...details(c, b, site),
    ...(meet ? { location: undefined } : {}),
    start: { dateTime: b.starts_at },
    end: { dateTime: b.ends_at },
    attendees: c.invite_client ? [{ email: b.email, displayName: b.name }] : undefined,
    guestsCanInviteOthers: false,
    extendedProperties: { private: { havenmark: b.workspace_id } },
    ...(meet ? { conferenceData: { createRequest: { requestId: b.id, conferenceSolutionKey: { type: "hangoutsMeet" } } } } : {}),
  });
  return { google_event_id: ev.id, google_calendar_id: c.add_to_calendar, ...(ev.hangoutLink ? { meet_url: ev.hangoutLink } : {}) };
}
/** Adds a video link that came after the event was made. */
export async function updateEvent(admin: SupabaseClient, c: GoogleConnection, b: Booking, site: string) {
  await call(admin, c, "PATCH", `${cal(b.google_calendar_id!)}/${encodeURIComponent(b.google_event_id!)}?${notify(c)}`, details(c, b, site));
}
export async function moveEvent(admin: SupabaseClient, c: GoogleConnection, b: Booking) {
  await call(admin, c, "PATCH", `${cal(b.google_calendar_id!)}/${encodeURIComponent(b.google_event_id!)}?${notify(c)}`, { start: { dateTime: b.starts_at }, end: { dateTime: b.ends_at } });
}
export async function removeEvent(admin: SupabaseClient, c: GoogleConnection, b: Booking) {
  try {
    await call(admin, c, "DELETE", `${cal(b.google_calendar_id!)}/${encodeURIComponent(b.google_event_id!)}?${notify(c)}`);
  } catch (e) {
    if (!(e instanceof GoogleError && (e.status === 404 || e.status === 410))) throw e; // already gone is fine
  }
}

/** What a new time resets: reminders go out again for it. */
export const newTime = () => ({ scheduled_at: new Date().toISOString(), reminded_day_at: null, reminded_hour_at: null, reminder_error: null });

/** Two-way sync: picks up bookings the owner moved or deleted in Google Calendar itself, and returns them. */
export async function pullChanges(admin: SupabaseClient, c: GoogleConnection) {
  const { data } = await admin.from("bookings").select("*").eq("workspace_id", c.workspace_id).eq("status", "booked").gt("ends_at", new Date().toISOString());
  const ours = new Map(((data ?? []) as Booking[]).filter((b) => b.google_event_id).map((b) => [b.google_event_id!, b]));
  const changed: Booking[] = [];
  if (ours.size) {
    type Ev = { id: string; status?: string; start?: { dateTime?: string }; end?: { dateTime?: string } };
    for (const id of new Set([...ours.values()].map((b) => b.google_calendar_id!))) {
      let page = "";
      do {
        const q = new URLSearchParams({ privateExtendedProperty: `havenmark=${c.workspace_id}`, showDeleted: "true", singleEvents: "true", maxResults: "250", timeMin: new Date(Date.now() - 86_400_000).toISOString(), ...(page ? { pageToken: page } : {}) });
        const r = await call<{ items?: Ev[]; nextPageToken?: string }>(admin, c, "GET", `${cal(id)}?${q}`);
        for (const e of r.items ?? []) {
          const b = ours.get(e.id);
          if (!b) continue;
          const save = (patch: Partial<Booking>) => admin.from("bookings").update(patch).eq("id", b.id).eq("workspace_id", c.workspace_id);
          if (e.status === "cancelled") {
            await save({ status: "cancelled" });
            changed.push({ ...b, status: "cancelled" });
          } else if (e.start?.dateTime && e.end?.dateTime && (Date.parse(e.start.dateTime) !== Date.parse(b.starts_at) || Date.parse(e.end.dateTime) !== Date.parse(b.ends_at))) {
            const next = { starts_at: new Date(e.start.dateTime).toISOString(), ends_at: new Date(e.end.dateTime).toISOString(), sync_error: null, ...newTime() };
            const { error } = await save(next);
            if (error) await save({ sync_error: "You moved this in Google Calendar to a time that overlaps another booking." });
            else changed.push({ ...b, ...next });
          }
        }
        page = r.nextPageToken ?? "";
      } while (page);
    }
  }
  await admin.from("google_connections").update({ synced_at: new Date().toISOString() }).eq("workspace_id", c.workspace_id);
  return changed;
}

export async function disconnect(admin: SupabaseClient, c: GoogleConnection) {
  try {
    await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", body: new URLSearchParams({ token: open(c.refresh_token, c.workspace_id) }), signal: AbortSignal.timeout(5000) });
  } catch {
    // The sign-in is deleted here even if Google can't be reached.
  }
  await admin.from("google_connections").delete().eq("workspace_id", c.workspace_id);
}
