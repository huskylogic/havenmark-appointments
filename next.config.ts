import type { NextConfig } from "next";

const base = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Appointment links hold a secret, so other sites never see the full address.
  { key: "Referrer-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: base },
      // Booking pages may be embedded in a customer's own website. Nothing else may.
      { source: "/((?!b/).*)", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }] },
    ];
  },
};

export default nextConfig;
