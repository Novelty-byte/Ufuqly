import type { Metadata } from "next";
import { ChatWindow } from "@/components/chat/chat-window";
import { HoldingPage } from "@/components/holding-page";
import { messages } from "@/messages/en";

export const metadata: Metadata = { title: `${messages.start.title} | ${messages.site.name}` };

/** The same page as the landing page, with the chat already open. */
export default function Start() {
  return (
    <>
      <HoldingPage title={messages.site.name} text={messages.site.description} />
      <ChatWindow defaultOpen />
    </>
  );
}
