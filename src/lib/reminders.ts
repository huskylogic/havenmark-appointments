import type { Booking } from "./types";

const HOUR = 3600_000;
export type Kind = "day" | "hour";
type Due = Pick<Booking, "starts_at" | "scheduled_at" | "reminded_day_at" | "reminded_hour_at">;

/**
 * Which reminder this booking needs right now. A reminder is skipped when the time was
 * picked after it would have gone out. `late` means there's little time left to retry.
 */
export function dueReminder(b: Due, rules: { remind_day: boolean; remind_hour: boolean }, now: number): { kind: Kind; late: boolean } | null {
  const start = Date.parse(b.starts_at);
  const left = start - now;
  const picked = start - Date.parse(b.scheduled_at);
  if (rules.remind_hour && !b.reminded_hour_at && left <= HOUR && left > 5 * 60_000 && picked >= HOUR) return { kind: "hour", late: left < HOUR / 2 };
  if (rules.remind_day && !b.reminded_day_at && left <= 24 * HOUR && left > 2 * HOUR && picked >= 24 * HOUR) return { kind: "day", late: left < 20 * HOUR };
  return null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A display name can't carry characters that would change the address. */
export const senderName = (title: string) => title.replace(/[^\p{L}\p{N} .&'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 70) || "Appointments";

export function reminderEmail(v: { title: string; accent: string; name: string; service: string; when: string; where: string; link: string | null; manage: string; kind: Kind }) {
  // Someone else may have typed this name, so only use it when it looks like one.
  const first = v.name.split(" ")[0];
  const hi = /^\p{L}[\p{L}'’-]{0,29}$/u.test(first) ? `Hi ${first},` : "Hello,";
  const lead = v.kind === "hour" ? "Your appointment is coming up soon." : "This is a reminder of your appointment.";
  const text = [hi, "", lead, "", v.service, v.when, v.link ? `Join here: ${v.link}` : v.where, "", `Need to change or cancel? ${v.manage}`, "", v.title].filter((x) => x !== null).join("\n");
  const button = (url: string, label: string) => `<a href="${esc(url)}" style="display:inline-block;background:${v.accent};color:#fff;text-decoration:none;font-weight:600;padding:12px 18px;border-radius:8px">${label}</a>`;
  const html = `<!doctype html><html><body style="margin:0;background:#e3e7ea;padding:24px 12px;font:16px/1.5 Arial,sans-serif;color:#0d0f11"><div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden"><div style="background:${v.accent};color:#fff;padding:20px 24px;font-size:20px;font-weight:700">${esc(v.title)}</div><div style="padding:24px"><p style="margin:0 0 14px">${esc(hi)}</p><p style="margin:0 0 14px">${lead}</p><p style="margin:0 0 18px">${esc(v.service)}<br><strong>${esc(v.when)}</strong>${v.link || !v.where ? "" : `<br>${esc(v.where)}`}</p>${v.link ? `<p style="margin:0 0 18px">${button(v.link, "Join the call")}</p>` : ""}<p style="margin:0">Need a different time? <a href="${esc(v.manage)}" style="color:#0d0f11">Change or cancel your appointment</a></p></div></div></body></html>`;
  return { subject: `Reminder: ${v.service}, ${v.when}`.replace(/\s+/g, " "), text, html };
}
