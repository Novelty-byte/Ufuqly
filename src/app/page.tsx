import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatWindow } from "@/components/chat/chat-window";
import { Close } from "@/components/landing/close";
import { Dates } from "@/components/landing/dates";
import { Hero } from "@/components/landing/hero";
import { Intro } from "@/components/landing/intro";
import { LandingMotion } from "@/components/landing/landing-motion";
import { Pitch } from "@/components/landing/pitch";
import { Services } from "@/components/landing/services";
import { SiteHeader } from "@/components/site/site-header";
import { messages } from "@/messages/en";
import "@/components/landing/landing.css";

const t = messages.landing;

export const metadata: Metadata = {
  title: t.title,
  description: t.description,
  openGraph: { title: t.title, description: t.description, siteName: messages.site.name, type: "website" },
};

/** Each Suspense part starts up on its own, so a phone is never held up by the whole page at once. */
export default function Home() {
  return (
    <>
      <Intro />
      <SiteHeader landing />
      <main id="landing">
        <Hero />
        <Dates />
        <Pitch />
        <Suspense>
          <Services />
        </Suspense>
      </main>
      <Close />
      <Suspense>
        <ChatWindow />
      </Suspense>
      <LandingMotion />
    </>
  );
}
