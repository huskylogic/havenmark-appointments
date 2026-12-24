// Checks everything people type before it is saved. Shared by the public page and the owner's screens.
import { minutesOf } from "./slots.ts";
import type { DayHours, Question, QuestionKind } from "./types.ts";

const KINDS: QuestionKind[] = ["short", "long", "choice", "yesno"];
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

export const isEmail = (v: string) => v.length <= 254 && /^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:".]+$/.test(v);

export function cleanQuestions(raw: unknown): Question[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 20)
    .map((q) => {
      const kind = KINDS.includes(q?.kind) ? (q.kind as QuestionKind) : "short";
      const options = kind === "choice" && Array.isArray(q.options) ? [...new Set<string>(q.options.map((o: unknown) => text(o, 100)))].filter(Boolean).slice(0, 20) : [];
      return { id: text(q?.id, 40).replace(/[^\w-]/g, ""), label: text(q?.label, 200), kind, required: !!q?.required, options };
    })
    .filter((q) => q.id && q.label && (q.kind !== "choice" || q.options.length > 0));
}

export type Answers = { ok: true; answers: { label: string; value: string }[] } | { ok: false; field: string; error: string };

export function readAnswers(questions: Question[], get: (name: string) => unknown): Answers {
  const answers = [];
  for (const q of questions) {
    const field = `q_${q.id}`;
    const value = text(get(field), q.kind === "long" ? 2000 : 300);
    if (q.required && !value) return { ok: false, field, error: `Please answer: ${q.label}` };
    const allowed = q.kind === "yesno" ? ["Yes", "No"] : q.kind === "choice" ? q.options : null;
    if (value && allowed && !allowed.includes(value)) return { ok: false, field, error: `Please pick one of the choices: ${q.label}` };
    answers.push({ label: q.label, value });
  }
  return { ok: true, answers };
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
/** The week from the form, or a message saying what to fix. */
export function readHours(get: (name: string) => unknown): DayHours[] | string {
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const week: DayHours[] = [];
  for (let i = 0; i < 7; i++) {
    const on = get(`on${i}`) === "on";
    const from = String(get(`from${i}`) ?? "09:00");
    const to = String(get(`to${i}`) ?? "17:00");
    if (on && (!HHMM.test(from) || !HHMM.test(to) || minutesOf(from) >= minutesOf(to))) return `${names[i]}'s end time needs to be after its start time.`;
    week.push({ on, from: HHMM.test(from) ? from : "09:00", to: HHMM.test(to) ? to : "17:00" });
  }
  return week;
}

/** One spreadsheet cell. A leading = + - or @ would run as a formula, so it gets an apostrophe. */
export function csvCell(v: string) {
  const s = /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
  return `"${s.replace(/"/g, '""')}"`;
}
