import type { ReactNode } from "react";
import { getMessages } from "@/messages/server";

/** A page that is only text: Privacy and Terms. */
export async function TextPage({ of, emails, children }: { of: "privacy" | "terms"; emails?: readonly string[]; children?: ReactNode }) {
  const { legal } = await getMessages();
  const t = legal[of];
  return (
    <main className="mx-auto max-w-2xl px-5 pt-8 pb-28 sm:px-6 sm:pt-12">
      <h1 className="text-h2">{t.title}</h1>
      <p className="mt-2 text-lead text-muted-foreground">{t.lead}</p>
      <p className="mt-2 text-small text-muted-foreground">{legal.updated}</p>
      {t.sections.map((section) => (
        <section key={section.title} className="mt-10">
          <h2 className="text-h3">{section.title}</h2>
          {section.items.map((item) => (
            <p key={item} className="mt-3 max-w-[62ch]">
              {item}
            </p>
          ))}
        </section>
      ))}
      {emails && (
        <section className="mt-10">
          <h2 className="text-h3">{legal.contact.title}</h2>
          <p className="mt-3 max-w-[62ch]">{legal.contact.text}</p>
          <ul className="mt-1">
            {emails.map((email) => (
              <li key={email}>
                <a href={`mailto:${email}`} className="inline-flex min-h-11 items-center font-medium break-all text-link underline decoration-link/40 hover:decoration-link">
                  {email}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="mt-10 flex flex-wrap gap-x-6">{children}</div>
    </main>
  );
}
