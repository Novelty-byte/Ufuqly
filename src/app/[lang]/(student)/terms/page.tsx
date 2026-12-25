import type { Metadata } from "next";
import { Link } from "@/components/flight/link";
import { TextPage } from "@/components/site/text-page";
import { getMessages } from "@/messages/server";

export async function generateMetadata(): Promise<Metadata> {
  const { legal, site } = await getMessages();
  return { title: `${legal.terms.title} | ${site.name}`, description: legal.terms.lead };
}

const linkClass = "inline-flex min-h-11 items-center font-medium text-link underline decoration-link/40 hover:decoration-link";

export default async function TermsPage() {
  const messages = await getMessages();
  return (
    <TextPage of="terms">
      <Link href="/settings" className={linkClass}>
        {messages.settings.link}
      </Link>
      <Link href="/privacy" className={linkClass}>
        {messages.legal.privacy.title}
      </Link>
    </TextPage>
  );
}
