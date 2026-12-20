import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { ReportProvider } from "@/lib/context/ReportContext";

export const metadata: Metadata = {
  metadataBase: new URL("https://astramix-ai.com"),
  title: {
    default: "AstraMix AI — Concrete Mix Design & Materials Procurement",
    template: "%s | AstraMix AI",
  },
  description:
    "Concrete compressive strength prediction, constrained mix optimization, and international materials procurement directory. Founded and developed by Nikolay Khachatryan.",
  keywords: [
    "AstraMix AI",
    "concrete mix design",
    "compressive strength prediction",
    "concrete mix optimization",
    "materials procurement",
    "civil engineering",
    "embodied carbon",
    "Nikolay Khachatryan",
  ],
  authors: [{ name: "Nikolay Khachatryan" }],
  creator: "Nikolay Khachatryan",
  openGraph: {
    type: "website",
    siteName: "AstraMix AI",
    title: "AstraMix AI — Concrete Mix Design & Materials Procurement",
    description:
      "Evaluate concrete mixes for compressive strength, cost, and embodied carbon, optimize proportions under constraints, and compare regional material suppliers.",
    url: "https://astramix-ai.com",
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/astramix-icon-32.png",
    apple: "/astramix-icon-192.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className="flex min-h-screen flex-col bg-[#F7F5EF] text-[#172D44] antialiased font-sans">
        <ReportProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </ReportProvider>
      </body>
    </html>
  );
}
