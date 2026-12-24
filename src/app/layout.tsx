import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/inter-tight";
import "./globals.css";

export const metadata: Metadata = {
  title: "Havenmark Appointments",
  description: "Online booking with the questions you always need answered first.",
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: "#0d0f11" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
