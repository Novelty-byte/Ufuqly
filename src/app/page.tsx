import { messages } from "@/messages/en";

// Holding page until the landing page is built in phase 8.
export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-4 px-6">
      <h1 className="text-h1">{messages.site.name}</h1>
      <p className="text-lead text-muted-foreground">{messages.site.description}</p>
    </main>
  );
}
