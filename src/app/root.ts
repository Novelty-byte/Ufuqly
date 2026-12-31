// What the two root layouts share: the students' one under [lang] and the admin's.
import type { Metadata, Viewport } from "next";
import { DM_Mono, Funnel_Display, Funnel_Sans } from "next/font/google";

const display = Funnel_Display({ variable: "--font-display", subsets: ["latin"], display: "swap" });
const text = Funnel_Sans({ variable: "--font-text", subsets: ["latin"], display: "swap" });
const code = DM_Mono({ variable: "--font-code", subsets: ["latin"], weight: ["400", "500"], display: "swap" });

export const htmlClass = `${display.variable} ${text.variable} ${code.variable} h-full antialiased`;

export const icons: Metadata["icons"] = {
  icon: [
    { url: "/favicon.ico", sizes: "any" },
    { url: "/favicon.svg", type: "image/svg+xml" },
  ],
  apple: "/apple-touch-icon.png",
};

/** What WhatsApp and others show beside a link to us: a still of the landing page. A page with its own `openGraph` has to name it again. */
export const shareImage = { url: "/share.jpg", width: 1200, height: 630, alt: "Ufuqly" };

export const viewport: Viewport = {
  themeColor: "#0e1530",
  // The phone keyboard shrinks the page, so the chat window (sized in dvh) stays above it.
  interactiveWidget: "resizes-content",
};
