import type { Metadata } from "next";
import { DM_Sans, DM_Serif_Display, Instrument_Serif } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "@/components/ui/sonner";
import { ExitModal } from "@/components/modals/exit-modal";
import { PracticeModal } from "@/components/modals/practice-modal";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const dmSerifDisplay = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-editorial",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-app-serif",
});

export const metadata: Metadata = {
  title: "Lingo — Adaptive Spanish Learning Platform",
  description:
    "Interactive Spanish learning powered by adaptive difficulty pacing, smart vocabulary revision, and transparent statistical machine learning.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html
        lang="en"
        className={`${dmSans.variable} ${dmSerifDisplay.variable} ${instrumentSerif.variable}`}
      >
        <body
          className={`${dmSans.className} bg-[#E6D5B8] text-black antialiased selection:bg-[#163829] selection:text-[#E6D5B8]`}
        >
          <Toaster />
          <ExitModal />
          <PracticeModal />
          {children}
        </body>
      </html>
    </ClerkProvider>
  );
}
