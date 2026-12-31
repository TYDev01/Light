import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/syne/latin-400.css";
import "@fontsource/syne/latin-ext-400.css";
import "@fontsource/syne/latin-500.css";
import "@fontsource/syne/latin-ext-500.css";
import "@fontsource/syne/latin-600.css";
import "@fontsource/syne/latin-ext-600.css";
import "@fontsource/syne/latin-700.css";
import "@fontsource/syne/latin-ext-700.css";
import "@fontsource/syne/latin-800.css";
import "@fontsource/syne/latin-ext-800.css";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-ext-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource/instrument-serif/latin-ext-400-italic.css";
import { CONFIG } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: CONFIG.brand, template: `%s · ${CONFIG.brand}` },
  description: "Live grid power, energy use and voltage at home",
};
export const viewport: Viewport = { themeColor: "#0C0E0F" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
