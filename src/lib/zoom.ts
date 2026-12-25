import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { open, seal } from "./secret-box";
import type { Booking, ZoomConnection } from "./types";

const NEEDS = ["meeting:write:meeting", "meeting:update:meeting", "meeting:delete:meeting", "user:read:user"];
export const zoomEnabled = () => !!(process.env.ZOOM_CLIENT_ID && process.env.ZOOM_CLIENT_SECRET && process.env.TOKEN_KEY);

/** Zoom asks for the permissions set on the app itself, so none are listed here. */
export const zoomAuthorizeUrl = (state: string, redirect: string) =>
  `https://zoom.us/oauth/authorize?${new URLSearchParams({ response_type: "code", client_id: process.env.ZOOM_CLIENT_ID!, redirect_uri: redirect, state })}`;

type Tokens = { access_token: string; refresh_token: string; expires_in?: number; scope?: string };
class SignInEnded extends Error {}

async function oauth(path: string, body: Record<string, string>) {
  return fetch(`https://zoom.us/oauth/${path}`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${process.env.ZOOM_CLIENT_ID}:${process.env.ZOOM_CLIENT_SECRET}`).toString("base64")}` },
    body: new URLSearchParams(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
}
async function tokenRequest(body: Record<string, string>): Promise<Tokens> {
  const res = await oauth("token", body);
  const json = (await res.json().catch(() => ({}))) as Tokens & { error?: string };
  if (json.error === "invalid_grant") throw new SignInEnded("Zoom ended the connection.");
  if (!res.ok || !json.access_token || !json.refresh_token) throw new Error(`Zoom sign-in failed (${res.status}).`);
  return json;
}
const stored = (t: Tokens, ws: string) => ({ access_token: seal(t.access_token, ws), refresh_token: seal(t.refresh_token, ws), expires_at: new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString(), last_error: null });

async function request<T>(token: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`https://api.zoom.us/v2${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (method === "DELETE" && res.status === 404) return null as T; // already gone is fine
  if (!res.ok) throw new Error(`Zoom answered ${res.status}.`);
  return (res.status === 204 ? null : await res.json()) as T;
}

export async function connectZoom(admin: SupabaseClient, workspaceId: string, code: string, redirect: string) {
  const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirect });
  const granted = (t.scope ?? "").split(/[\s,]+/);
  const missing = NEEDS.filter((s) => !granted.includes(s));
  if (missing.length) throw new Error(`The Zoom app is missing these permissions: ${missing.join(", ")}`);
  const me = await request<{ email?: string }>(t.access_token, "GET", "/users/me");
  const { error } = await admin.from("zoom_connections").upsert({ workspace_id: workspaceId, account_email: me.email ?? null, ...stored(t, workspaceId) }, { onConflict: "workspace_id" });
  if (error) throw new Error(error.message);
  return "connected" as const;
}

export async function getZoom(admin: SupabaseClient, workspaceId: string) {
  if (!zoomEnabled()) return null;
  const { data, error } = await admin.from("zoom_connections").select("*").eq("workspace_id", workspaceId).maybeSingle<ZoomConnection>();
  if (error) throw new Error(error.message);
  return data;
}

async function accessToken(admin: SupabaseClient, z: ZoomConnection) {
  if (Date.parse(z.expires_at) > Date.now() + 120_000) return open(z.access_token, z.workspace_id);
  try {
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: open(z.refresh_token, z.workspace_id) });
    const { error } = await admin.from("zoom_connections").update(stored(t, z.workspace_id)).eq("workspace_id", z.workspace_id);
    if (error) throw new Error(error.message);
    return t.access_token;
  } catch (e) {
    if (!(e instanceof SignInEnded)) throw e;
    // Zoom's refresh tokens work once, so another request may have just used this one.
    const latest = await getZoom(admin, z.workspace_id);
    if (latest && latest.refresh_token !== z.refresh_token) return open(latest.access_token, z.workspace_id);
    await admin.from("zoom_connections").update({ last_error: "Zoom ended the connection. New bookings won't get a Zoom link until you connect again." }).eq("workspace_id", z.workspace_id);
    throw e;
  }
}

// Zoom wants times without fractions of a second.
const time = (b: Booking) => ({ start_time: new Date(b.starts_at).toISOString().replace(/\.\d+Z$/, "Z"), duration: Math.round((Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 60_000) });

/** use_pmi is off so clients never share the owner's personal room, even if that is their Zoom default. */
export async function addMeeting(admin: SupabaseClient, z: ZoomConnection, b: Booking) {
  const m = await request<{ id: number; join_url: string }>(await accessToken(admin, z), "POST", "/users/me/meetings", { topic: `${b.service_name}: ${b.name}`.slice(0, 200), type: 2, ...time(b), settings: { use_pmi: false, waiting_room: true, join_before_host: false } });
  return { zoom_meeting_id: String(m.id), meet_url: m.join_url };
}
export async function moveMeeting(admin: SupabaseClient, z: ZoomConnection, b: Booking) {
  await request(await accessToken(admin, z), "PATCH", `/meetings/${b.zoom_meeting_id}`, time(b));
}
export async function removeMeeting(admin: SupabaseClient, z: ZoomConnection, b: Booking) {
  await request(await accessToken(admin, z), "DELETE", `/meetings/${b.zoom_meeting_id}`);
}
export async function disconnectZoom(admin: SupabaseClient, z: ZoomConnection) {
  try {
    await oauth("revoke", { token: open(z.access_token, z.workspace_id) });
  } catch {
    // The sign-in is deleted here even if Zoom can't be reached.
  }
  await admin.from("zoom_connections").delete().eq("workspace_id", z.workspace_id);
}
