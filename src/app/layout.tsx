import type { ReactNode } from "react";
import { Sarabun } from "next/font/google";
import "./globals.css";

// Downloaded at build time and served from our own origin (works offline at runtime).
const sarabun = Sarabun({
  subsets: ["thai", "latin"],
  weight: ["400", "600", "700"],
  display: "swap",
  variable: "--font-sarabun",
});

export const metadata = { title: "BMS Executive Project Monitoring Dashboard" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th" className={sarabun.variable}>
      <body>{children}</body>
    </html>
  );
}
