import type { Metadata } from "next";
import Link from "next/link";
import { CheckForm } from "@/components/check/check-form";
import { Scene } from "@/components/site/scene";
import { messages } from "@/messages/en";

const t = messages.check;

export const metadata: Metadata = { title: `${t.title} | ${messages.site.name}`, description: t.lead };

export default function CheckPage() {
  return (
    <>
      <Scene of="check" />
      <main className="mx-auto max-w-2xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
        <h1 className="text-h2">{t.title}</h1>
        <p className="mt-2 text-lead text-muted-foreground">{t.lead}</p>
        <CheckForm />
        <Link href="/compete" className="mt-10 inline-block min-h-11 content-center font-medium text-link underline decoration-link/40 hover:decoration-link">
          {messages.compete.title}
        </Link>
      </main>
    </>
  );
}
