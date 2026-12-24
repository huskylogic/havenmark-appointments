// Dates and times as people read them. Works on the server and in the browser.
const f = (tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: tz, ...o });
type T = number | string;
export const timeOf = (t: T, tz: string) => f(tz, { hour: "numeric", minute: "2-digit" }).format(new Date(t)).replace(/\u202f/g, " "); // some browsers use a special space here, others don't
export const dateOf = (t: T, tz: string) => f(tz, { weekday: "long", month: "long", day: "numeric" }).format(new Date(t));
export const zoneOf = (t: T, tz: string) => f(tz, { timeZoneName: "short" }).formatToParts(new Date(t)).find((p) => p.type === "timeZoneName")?.value.replace("GMT+0", "GMT") ?? tz; // browsers and servers name London differently
export const whenOf = (t: T, tz: string) => `${dateOf(t, tz)} at ${timeOf(t, tz)} ${zoneOf(t, tz)}`;
export const lengthOf = (n: number) => (n < 60 ? `${n} min` : n % 60 ? `${Math.floor(n / 60)} hr ${n % 60} min` : `${n / 60} hr`);
export const ZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "America/Toronto", "Europe/London"];
export const zoneName = (tz: string) => tz.split("/").pop()!.replace(/_/g, " ");
