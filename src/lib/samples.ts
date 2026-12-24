// Sample businesses for the demo login. People and businesses are made up.
import type { DayHours, Question, QuestionKind } from "./types";

const q = (label: string, kind: QuestionKind = "short", required = true, options: string[] = []): Question => ({ id: label.toLowerCase().replace(/[^a-z]+/g, "_").slice(0, 30), label, kind, required, options });
const week = (from: string, to: string, sat = false): DayHours[] => [0, 1, 2, 3, 4, 5, 6].map((d) => ({ on: d === 6 ? sat : d > 0, from: d === 6 ? "09:00" : from, to: d === 6 ? "12:00" : to }));
type S = { name: string; minutes: number; place: string; description: string; questions: Question[] };
/** service index, which open day, which open time that day, answers in order */
type P = { name: string; email: string; service: number; day: number; slot: number; answers: string[] };
export type Sample = { label: string; title: string; accent: string; intro: string; hours: DayHours[]; buffer_min: number; notice_hours: number; max_per_day: number; services: S[]; people: P[] };

export const SAMPLES: Record<string, Sample> = {
  travel: {
    label: "Travel agency", title: "Lakeside Travel Co.", accent: "#0B5F6B", intro: "Tell us where you want to go and pick a time to talk it through. The first call is free.",
    hours: week("10:00", "18:00", true), buffer_min: 15, notice_hours: 12, max_per_day: 0,
    services: [
      { name: "Trip planning call", minutes: 30, place: "Phone", description: "For new trips of any size", questions: [q("Where would you like to go?"), q("Rough travel dates", "short", false), q("How many travelers?"), q("Budget per person", "choice", false, ["Under $1,500", "$1,500 to $3,000", "Over $3,000", "Not sure yet"]), q("Anything we should plan around?", "long", false)] },
      { name: "Cruise consultation", minutes: 45, place: "Video call", description: "Compare ships, cabins and routes", questions: [q("Have you cruised before?", "yesno"), q("Ocean or river?", "choice", true, ["Ocean", "River", "Not sure"])] },
      { name: "Pre-trip check-in", minutes: 15, place: "Phone", description: "Last questions before you leave", questions: [q("Your departure date")] },
    ],
    people: [
      { name: "Dana Whitcomb", email: "dana@example.com", service: 0, day: 0, slot: 1, answers: ["Lisbon and Porto", "Mid May", "2", "$1,500 to $3,000", "One of us uses a cane, so not too many stairs."] },
      { name: "Marcus Hale", email: "marcus@example.com", service: 1, day: 1, slot: 4, answers: ["No", "River"] },
      { name: "Priya Raman", email: "priya@example.com", service: 2, day: 3, slot: 6, answers: ["The second week of next month"] },
    ],
  },
  consultant: {
    label: "Consultant", title: "Northline Advisory", accent: "#0F3A6B", intro: "Practical help with operations and finance for owner-led firms.",
    hours: week("09:00", "17:00"), buffer_min: 15, notice_hours: 24, max_per_day: 4,
    services: [
      { name: "Intro call", minutes: 30, place: "Video call", description: "See if we are a good fit", questions: [q("Company name"), q("How many employees?", "choice", true, ["1 to 5", "6 to 20", "21 to 50", "More than 50"]), q("What do you want to fix first?", "long")] },
      { name: "Working session", minutes: 90, place: "Video call", description: "For current clients", questions: [q("What should we get done?", "long")] },
      { name: "Monthly review", minutes: 60, place: "Our office", description: "Numbers and next steps", questions: [q("Topics to add to the agenda", "long", false)] },
    ],
    people: [
      { name: "Ellen Voss", email: "ellen@example.com", service: 0, day: 0, slot: 3, answers: ["Voss Interiors", "6 to 20", "Quotes take us a week to get out the door."] },
      { name: "Tomas Reyes", email: "tomas@example.com", service: 2, day: 2, slot: 5, answers: ["Hiring a second estimator"] },
    ],
  },
  trades: {
    label: "Heating and plumbing", title: "Harbor Heating and Plumbing", accent: "#9A3412", intro: "Book a visit or an estimate online. For a gas smell or a burst pipe, call us instead.",
    hours: week("08:00", "16:00", true), buffer_min: 30, notice_hours: 4, max_per_day: 6,
    services: [
      { name: "Free estimate", minutes: 60, place: "Your address", description: "New systems and larger jobs", questions: [q("Service address"), q("What do you need done?", "choice", true, ["Furnace or boiler", "Air conditioning", "Water heater", "Plumbing", "Something else"]), q("Tell us about the job", "long", false)] },
      { name: "Repair visit", minutes: 90, place: "Your address", description: "Something is not working", questions: [q("Service address"), q("What is it doing?", "long"), q("Is the water or heat off right now?", "yesno")] },
      { name: "Yearly tune-up", minutes: 60, place: "Your address", description: "Keep your system running well", questions: [q("Service address"), q("System age, if you know it", "short", false)] },
    ],
    people: [
      { name: "Joan Pruitt", email: "joan@example.com", service: 1, day: 0, slot: 1, answers: ["18 Alder Lane", "Water heater is leaking at the base.", "Yes"] },
      { name: "Sam Okafor", email: "sam@example.com", service: 0, day: 1, slot: 2, answers: ["402 Ferry Road", "Furnace or boiler", ""] },
      { name: "Rita Lund", email: "rita@example.com", service: 2, day: 2, slot: 4, answers: ["77 Baseline Road", "About 9 years"] },
    ],
  },
};
