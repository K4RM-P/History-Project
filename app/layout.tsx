import type { Metadata, Viewport } from "next";
import { Special_Elite, Black_Ops_One } from "next/font/google";
import "./globals.css";

const type = Special_Elite({ weight: "400", subsets: ["latin"], variable: "--font-type", display: "swap" });
const stamp = Black_Ops_One({ weight: "400", subsets: ["latin"], variable: "--font-stamp", display: "swap" });

export const metadata: Metadata = { title: "Cold War Case Files", description: "Classified. Eyes only." };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${type.variable} ${stamp.variable}`}>
      <body className="desk min-h-screen font-type antialiased">{children}</body>
    </html>
  );
}
