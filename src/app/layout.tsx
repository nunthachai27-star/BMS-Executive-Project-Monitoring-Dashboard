import type { ReactNode } from "react";

export const metadata = { title: "BMS Executive Project Monitoring Dashboard" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap"
        />
      </head>
      <body style={{ margin: 0, fontFamily: "Sarabun, sans-serif" }}>{children}</body>
    </html>
  );
}
