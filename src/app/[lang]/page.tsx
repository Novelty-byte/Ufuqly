import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatLauncher } from "@/components/chat/chat-launcher";
import { Boards } from "@/components/landing/boards";
import { Close } from "@/components/landing/close";
import { Dates } from "@/components/landing/dates";
import { Hero } from "@/components/landing/hero";
import { Intro } from "@/components/landing/intro";
import { LandingMotion } from "@/components/landing/landing-motion";
import { Pitch } from "@/components/landing/pitch";
import { Services } from "@/components/landing/services";
import { Story } from "@/components/landing/story/story";
import { SiteHeader } from "@/components/site/site-header";
import "@/components/landing/landing.css";
import { getMessages } from "@/messages/server";
import { shareImage } from "../root";

export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  const t = messages.landing;
  return {
    title: t.title,
    description: t.description,
    openGraph: { title: t.title, description: t.description, siteName: messages.site.name, type: "website", images: shareImage },
  };
}

/** Each Suspense part starts up on its own, so a phone is never held up by the whole page at once. */
export default function Home() {
  return (
    <>
      <Intro />
      <SiteHeader landing />
      <main id="landing">
        <Hero />
        <Dates />
        <Boards />
        <Pitch />
        <Suspense>
          <Services />
        </Suspense>
        <Suspense>
          <Story />
        </Suspense>
      </main>
      <Close />
      <ChatLauncher />
      <LandingMotion />
    </>
  );
}
