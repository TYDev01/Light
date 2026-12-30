import type { NextConfig } from "next";

const config: NextConfig = {
  // This app lives inside the tracker's repo; keep Next.js from looking further up.
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ],
  }],
};

export default config;
