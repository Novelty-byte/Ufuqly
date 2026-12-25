import type { ReactNode } from "react";
import { getMessages } from "@/messages/server";

/** A page that is only text: Privacy and Terms. */
export async function TextPage({ of, children }: { of: "privacy" | "terms"; children?: ReactNode }) {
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
      <div className="mt-10 flex flex-wrap gap-x-6">{children}</div>
    </main>
  );
}
