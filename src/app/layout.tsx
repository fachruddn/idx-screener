import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IDX Screener Pro — Fundamental & Scalping Radar",
  description:
    "Dashboard screener saham Bursa Efek Indonesia (BEI/IDX): valuasi fundamental Benjamin Graham, preset Deep Value & Dividen, serta Radar Scalping RVOL.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark">
      <body className="min-h-screen bg-[#080c15] text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
