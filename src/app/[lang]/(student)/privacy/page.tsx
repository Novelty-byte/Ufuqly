import type { Metadata } from "next";
import { Link } from "@/components/flight/link";
import { TextPage } from "@/components/site/text-page";
import { getMessages } from "@/messages/server";

export async function generateMetadata(): Promise<Metadata> {
  const { legal, site } = await getMessages();
  return { title: `${legal.privacy.title} | ${site.name}`, description: legal.privacy.lead };
}

const CONTACT = ["muhammadhuzaifa@noveltybyte.xyz", "muhammadhuzaifakhan.pk@gmail.com"];
const linkClass = "inline-flex min-h-11 items-center font-medium text-link underline decoration-link/40 hover:decoration-link";

export default async function PrivacyPage() {
  const messages = await getMessages();
  return (
    <TextPage of="privacy" emails={CONTACT}>
      <Link href="/settings" className={linkClass}>
        {messages.settings.link}
      </Link>
      <Link href="/terms" className={linkClass}>
        {messages.legal.terms.title}
      </Link>
    </TextPage>
  );
}
