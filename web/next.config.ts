import type { NextConfig } from "next";

const config: NextConfig = {
  // This app lives inside the tracker's repo; keep Next.js from looking further up.
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
};

export default config;
