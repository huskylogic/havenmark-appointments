import type { Metadata } from "next";

/** How the owner's app looks when added to a phone's home screen. Not used on clients' pages. */
export const homeScreen: Metadata = {
  manifest: "/booking.webmanifest",
  appleWebApp: { capable: true, title: "Booking", statusBarStyle: "black" },
};
