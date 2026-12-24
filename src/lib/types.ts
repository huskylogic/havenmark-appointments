export type DayHours = { on: boolean; from: string; to: string };
export type QuestionKind = "short" | "long" | "choice" | "yesno";
export type Question = { id: string; label: string; kind: QuestionKind; required: boolean; options: string[] };

export type BookingPage = {
  workspace_id: string;
  slug: string;
  title: string;
  intro: string;
  accent: string;
  is_open: boolean;
  tz: string;
  hours: DayHours[];
  buffer_min: number;
  notice_hours: number;
  ahead_days: number;
  max_per_day: number;
  days_off: string[];
};

export type Service = {
  id: string;
  workspace_id: string;
  name: string;
  description: string;
  minutes: number;
  place: string;
  meet: boolean;
  questions: Question[];
  position: number;
};

export type Booking = {
  id: string;
  workspace_id: string;
  service_id: string | null;
  service_name: string;
  place: string;
  starts_at: string;
  ends_at: string;
  name: string;
  email: string;
  answers: { label: string; value: string }[];
  visitor_tz: string;
  status: "booked" | "cancelled";
  manage_token: string;
  google_event_id: string | null;
  google_calendar_id: string | null;
  meet_url: string | null;
  sync_error: string | null;
  is_sample: boolean;
};

export type GoogleConnection = {
  workspace_id: string;
  account_email: string | null;
  access_token: string;
  refresh_token: string;
  expires_at: string;
  check_calendars: string[];
  add_to_calendar: string;
  invite_client: boolean;
  include_answers: boolean;
  two_way: boolean;
  last_error: string | null;
  synced_at: string | null;
};

/** Every accent is dark enough for white text on top. */
export const ACCENTS = ["#0F3A6B", "#0B5F6B", "#1D5B3A", "#5B2A86", "#8A1F4B", "#9A3412", "#7A4A00", "#24292E"];
