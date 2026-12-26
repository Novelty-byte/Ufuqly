import type { Metadata } from "next";
import { ChatFull } from "@/components/chat/chat-full";
import { Scene } from "@/components/site/scene";
import { getMessages } from "@/messages/server";


export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  const t = messages.start;
  return { title: `${t.title} | ${messages.site.name}` };
}

/** The full chat page: every "Start planning" button comes here, and so does "Your plan" until there is one. */
export default async function Start() {
  const messages = await getMessages();
  const t = messages.start;
  return (
    <>
      <Scene of="start" />
      <main className="chat-page" data-here="">
        <div className="chat-aside">
          <h1 className="text-h1">{t.heading}</h1>
          <p className="text-lead text-muted-foreground">{t.lead}</p>
          <ol>
            {t.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
        <ChatFull />
      </main>
    </>
  );
}
