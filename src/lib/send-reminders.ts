import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getConnection } from "./google";
import { syncFromGoogle } from "./booking";
import { dueReminder, reminderEmail, senderName } from "./reminders";
import { siteUrl } from "./site";
import type { Booking, BookingPage } from "./types";
import { whenOf } from "./when";

export const emailEnabled = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

async function send(page: BookingPage, to: string, key: string, mail: { subject: string; text: string; html: string }): Promise<"sent" | "retry" | "refused"> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ from: `${senderName(page.title)} <${process.env.EMAIL_FROM}>`, to: [to], ...(page.reply_to ? { reply_to: page.reply_to } : {}), ...mail }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok || res.status === 409) return "sent"; // 409: this same reminder already went out
    console.error("Reminder email failed:", res.status, ((await res.json().catch(() => null)) as { name?: string } | null)?.name ?? "");
    return res.status === 400 || res.status === 422 ? "refused" : "retry";
  } catch {
    return "retry";
  }
}

/** Sends every reminder that is due. Safe to run twice at once: each one is claimed first. */
export async function sendReminders(admin: SupabaseClient) {
  if (!emailEnabled()) return;
  const site = await siteUrl();
  const upcoming = async (ws?: string) => {
    const now = Date.now();
    let q = admin.from("bookings").select("*").eq("status", "booked").eq("is_sample", false).gt("starts_at", new Date(now).toISOString()).lt("starts_at", new Date(now + 24 * 3600_000 + 60_000).toISOString());
    if (ws) q = q.eq("workspace_id", ws);
    const { data, error } = await q.order("starts_at").limit(500);
    if (error) throw new Error(error.message);
    return data as Booking[];
  };
  for (const ws of new Set((await upcoming()).map((b) => b.workspace_id))) {
    const [{ data: space }, { data: page }] = await Promise.all([
      admin.from("workspaces").select("is_demo").eq("id", ws).single(),
      admin.from("booking_pages").select("*").eq("workspace_id", ws).single<BookingPage>(),
    ]);
    if (!space || space.is_demo || !page) continue; // demo accounts never email anyone
    const due = (list: Booking[]) => list.flatMap((b) => { const d = dueReminder(b, page, Date.now()); return d ? [{ b, ...d }] : []; });
    if (!due(await upcoming(ws)).length) continue;

    // The owner may have moved or deleted it in Google Calendar, so look there first.
    let checked = true;
    const c = await getConnection(admin, ws).catch(() => null);
    if (c?.two_way && !c.last_error) await syncFromGoogle(admin, c).catch(() => (checked = false));

    for (const { b, kind, late } of due(await upcoming(ws))) {
      if (!checked && !late) continue; // try again in five minutes
      const column = kind === "hour" ? "reminded_hour_at" : "reminded_day_at";
      const { data: mine } = await admin.from("bookings").update({ [column]: new Date().toISOString() }).eq("id", b.id).eq("status", "booked").eq("starts_at", b.starts_at).is(column, null).select("id");
      if (!mine?.length) continue; // another run has it, or it just changed
      const mail = reminderEmail({ title: page.title, accent: page.accent, name: b.name, service: b.service_name, when: whenOf(b.starts_at, b.visitor_tz), where: b.place, link: b.meet_url, manage: `${site}/manage/${b.manage_token}`, kind });
      const result = await send(page, b.email, `${b.id}-${kind}-${Date.parse(b.starts_at)}`, mail);
      if (result === "retry") await admin.from("bookings").update({ [column]: null }).eq("id", b.id);
      else await admin.from("bookings").update({ reminder_error: result === "refused" ? "The reminder email couldn't be sent. Check the client's address." : null }).eq("id", b.id);
    }
  }
}
