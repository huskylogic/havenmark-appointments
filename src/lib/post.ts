import type { PublicResult } from "./types";

/** Sends a form and, when it worked, opens the appointment page. */
export async function post(url: string, fd: FormData): Promise<PublicResult> {
  let r: PublicResult;
  try {
    r = await (await fetch(url, { method: "POST", body: fd })).json();
  } catch {
    return { error: "We couldn't reach the site. Check your connection and try again." };
  }
  if (r.token) {
    // A full page load, so an older open page still lands on the current version.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/manage/${r.token}`);
    await new Promise(() => {}); // stay on "Booking…" until the next page opens
  }
  return r;
}
