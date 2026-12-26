import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanQuestions, csvCell, isEmail, readAnswers, readHours } from "./forms.ts";
import { open, seal } from "./secret-box.ts";
import { MIN, dayKey, openSlots, toUtc, without, type Rules } from "./slots.ts";

import { dueReminder, reminderEmail, senderName } from "./reminders.ts";

const NY = "America/New_York";
const rules = (o: Partial<Rules> = {}): Rules => ({ tz: NY, hours: Array(7).fill({ on: true, from: "09:00", to: "11:00" }), buffer_min: 15, notice_hours: 0, ahead_days: 3, max_per_day: 0, days_off: [], ...o });
const now = Date.parse("2027-03-12T05:00Z");
const on = (day: string, slots: number[]) => slots.filter((t) => dayKey(t, NY) === day).map((t) => new Date(t).toISOString().slice(11, 16));
const at = (iso: string, m = 30) => ({ start: Date.parse(iso), end: Date.parse(iso) + m * MIN });
const run = (o: Partial<Parameters<typeof openSlots>[0]> = {}) => openSlots({ minutes: 30, rules: rules(), booked: [], now, ...o });

test("open times keep the same clock time across a clock change", () => {
  assert.deepEqual(on("2027-03-12", run()), ["14:00", "14:30", "15:00", "15:30"]);
  assert.deepEqual(on("2027-03-14", run()), ["13:00", "13:30", "14:00", "14:30"]);
  assert.equal(toUtc("2027-03-14", 150, NY), null); // 2:30 AM doesn't exist that day
});
test("bookings and Google events both block, with the gap around them", () => {
  assert.deepEqual(on("2027-03-12", run({ booked: [at("2027-03-12T14:30Z")] })), ["15:30"]);
  assert.deepEqual(on("2027-03-12", run({ busy: [at("2027-03-12T14:30Z")] })), ["15:30"]);
  assert.deepEqual(on("2027-03-12", run({ busy: [at("2027-03-12T14:30Z")], rules: rules({ buffer_min: 0 }) })), ["14:00", "15:00", "15:30"]);
});
test("travel time replaces a shorter gap, on both sides, for either appointment", () => {
  const r = rules({ buffer_min: 0 });
  const b = at("2027-03-12T14:30Z");
  assert.deepEqual(on("2027-03-12", run({ booked: [b], rules: r })), ["14:00", "15:00", "15:30"]);
  assert.deepEqual(on("2027-03-12", run({ booked: [{ ...b, travel: 30 }], rules: r })), ["15:30"]); // the visit already booked
  assert.deepEqual(on("2027-03-12", run({ booked: [b], travel: 30, rules: r })), ["15:30"]); // the visit being booked
  assert.deepEqual(on("2027-03-12", run({ busy: [b], travel: 30, rules: r })), ["15:30"]); // against Google Calendar
  assert.deepEqual(on("2027-03-12", run({ booked: [b], travel: 10, rules: rules({ buffer_min: 30 }) })), ["15:30"]); // not added together
});
test("days off, notice and daily limit", () => {
  assert.deepEqual(on("2027-03-13", run({ rules: rules({ days_off: ["2027-03-13"] }) })), []);
  assert.deepEqual(on("2027-03-12", run({ rules: rules({ notice_hours: 10 }) })), ["15:00", "15:30"]);
  assert.deepEqual(on("2027-03-12", run({ booked: [at("2027-03-12T14:00Z")], rules: rules({ max_per_day: 1 }) })), []);
  // Google events don't use up the daily limit.
  assert.ok(on("2027-03-12", run({ busy: [at("2027-03-12T14:00Z")], rules: rules({ max_per_day: 1 }) })).length);
});
test("moving a booking frees its own time only", () => {
  assert.deepEqual(without([{ start: 0, end: 10 }], { start: 3, end: 5 }), [{ start: 0, end: 3 }, { start: 5, end: 10 }]);
  assert.deepEqual(without([{ start: 0, end: 3 }], { start: 3, end: 5 }), [{ start: 0, end: 3 }]);
});
test("answers are checked against the questions", () => {
  const qs = cleanQuestions([{ id: "a", label: "Budget", kind: "choice", required: true, options: ["Under $1,500", " "] }, { id: "b", label: "", kind: "short" }, { id: "c", label: "x", kind: "choice", options: [] }]);
  assert.equal(qs.length, 1);
  assert.equal(readAnswers(qs, () => "").ok, false);
  assert.equal(readAnswers(qs, () => "Free").ok, false);
  assert.deepEqual(readAnswers(qs, () => "Under $1,500"), { ok: true, answers: [{ label: "Budget", value: "Under $1,500" }] });
});
test("hours, email and spreadsheet cells", () => {
  assert.equal(typeof readHours((n) => (n === "on1" ? "on" : n === "from1" ? "17:00" : "09:00")), "string");
  assert.ok(isEmail("a.b@example.co") && !isEmail("a@b") && !isEmail("a@b.co,c@d.co") && !isEmail("a b@c.co"));
  assert.equal(csvCell('=1+"1"'), `"'=1+""1"""`);
});
test("sign-ins are sealed to one workspace", () => {
  process.env.TOKEN_KEY = Buffer.alloc(32, 7).toString("base64");
  const s = seal("token", "ws1");
  assert.ok(!s.includes("token"));
  assert.equal(open(s, "ws1"), "token");
  assert.throws(() => open(s, "ws2"));
});

test("reminders go out a day and an hour before, once, and not for last-minute bookings", () => {
  const start = Date.parse("2027-03-12T15:00Z");
  const b = (picked: string) => ({ starts_at: new Date(start).toISOString(), scheduled_at: picked, reminded_day_at: null as string | null, reminded_hour_at: null as string | null });
  const due = (hoursLeft: number, x: ReturnType<typeof b>, r = { remind_day: true, remind_hour: true }) => dueReminder(x, r, start - hoursLeft * 3600_000)?.kind ?? null;
  const early = b("2027-03-01T00:00Z");
  assert.deepEqual([25, 24, 23.9, 3, 1.5, 1, 0.5, 0.05, -1].map((h) => due(h, early)), [null, "day", "day", "day", null, "hour", "hour", null, null]);
  assert.equal(due(23.9, { ...early, reminded_day_at: "x" }), null);
  assert.equal(due(1, { ...early, reminded_hour_at: "x" }), null);
  assert.equal(due(23, early, { remind_day: false, remind_hour: true }), null);
  assert.equal(due(1, early, { remind_day: true, remind_hour: false }), null);
  assert.equal(due(5, b("2027-03-12T09:00Z")), null); // picked 6 hours ahead: no day reminder
  assert.equal(due(1, b("2027-03-12T09:00Z")), "hour");
  assert.equal(due(0.6, b("2027-03-12T14:20Z")), null); // picked 40 minutes ahead
});
test("reminder emails can't be used to smuggle in links or headers", () => {
  const v = { title: "A <b>Co", accent: "#0F3A6B", name: "http://bad.example x", service: "Call <i>", when: "Friday", where: "Phone", link: null, manage: "https://x.example/m", kind: "day" as const };
  const m = reminderEmail(v);
  assert.ok(m.text.startsWith("Hello,") && !m.html.includes("bad.example") && !m.html.includes("<i>") && !m.html.includes("<b>Co"));
  assert.ok(reminderEmail({ ...v, name: "Zoë O'Neil" }).text.startsWith("Hi Zoë,"));
  assert.equal(senderName('Evil" <a@b.c>\r\nBcc: x'), "Evil a b.c Bcc x");
});
