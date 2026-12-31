import { Link } from "@/components/flight/link";
import { Lost } from "@/components/lost/lost";
import { getMessages } from "@/messages/server";

export default async function NotFound() {
  const messages = await getMessages();
  const t = messages.lost;
  return (
    <main>
      <Lost />
      <div className="mx-auto flex max-w-5xl flex-col items-start gap-4 px-6 pt-8 pb-12">
        <h1 className="text-h1">{t.title}</h1>
        <p className="text-lead text-muted-foreground">{t.text}</p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 py-2.5 font-medium text-primary-foreground transition-[background-color,scale] duration-(--motion-fast) hover:bg-primary/85 active:scale-97">
            {t.home}
          </Link>
          <Link href="/plan" className="inline-flex min-h-11 items-center font-medium text-link underline decoration-link/40 hover:decoration-link">
            {messages.nav.plan}
          </Link>
        </div>
      </div>
    </main>
  );
}
