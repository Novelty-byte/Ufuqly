import { ChatWindow } from "@/components/chat/chat-window";
import { HoldingPage } from "@/components/holding-page";
import { messages } from "@/messages/en";

// Holding page until the landing page is built in phase 8. It hosts the chat launcher.
export default function Home() {
  return (
    <>
      <HoldingPage title={messages.site.name} text={messages.site.description} />
      <ChatWindow />
    </>
  );
}
