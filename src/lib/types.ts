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
  remind_day: boolean;
  remind_hour: boolean;
  reply_to: string;
};

export type Video = "none" | "meet" | "zoom";
export const placeOf = (s: { video: Video; place: string }) => (s.video === "zoom" ? "Zoom" : s.video === "meet" ? "Google Meet" : s.place);

export type Service = {
  id: string;
  workspace_id: string;
  name: string;
  description: string;
  minutes: number;
  place: string;
  video: Video;
  travel_min: number;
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
  travel_min: number;
  name: string;
  email: string;
  answers: { label: string; value: string }[];
  visitor_tz: string;
  status: "booked" | "cancelled";
  manage_token: string;
  google_event_id: string | null;
  google_calendar_id: string | null;
  meet_url: string | null;
  zoom_meeting_id: string | null;
  scheduled_at: string;
  reminded_day_at: string | null;
  reminded_hour_at: string | null;
  reminder_error: string | null;
  sync_error: string | null;
  is_sample: boolean;
};

/** Notes the owner can fix with "Try again", as opposed to by hand. */
export const canRetry = (note: string | null) => !!note && !/still has|overlaps/.test(note);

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

export type ZoomConnection = Pick<GoogleConnection, "workspace_id" | "account_email" | "access_token" | "refresh_token" | "expires_at" | "last_error">;

/** What the public pages get back: a link token when it worked, or what to fix. */
export type PublicResult = { token?: string; error?: string; field?: string; pick?: boolean };

/** Every accent is dark enough for white text on top. */
export const ACCENTS = ["#0F3A6B", "#0B5F6B", "#1D5B3A", "#5B2A86", "#8A1F4B", "#9A3412", "#7A4A00", "#24292E"];
