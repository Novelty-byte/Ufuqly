import Link from "next/link";
import { Wordmark } from "@/components/site/wordmark";
import { getMessages } from "@/messages/server";


export async function Close() {
  const messages = await getMessages();
  const t = messages.landing.close;
  const nav = messages.nav;
  return (
    <footer className="close dark">
      <div className="land-wrap">
        <div className="close-ask">
          <h2 className="text-h1">{t.title}</h2>
          <p className="text-lead text-muted-foreground">{t.lead}</p>
          <Link href="/start" className="land-button">
            {t.start}
          </Link>
        </div>
        <div className="close-foot">
          <Wordmark className="h-9 w-auto" />
          <nav aria-label={t.footer}>
            <ul>
              {(
                [
                  ["/plan", nav.plan],
                  ["/compete", nav.compete],
                  ["/check", nav.check],
                  ["/us", nav.us],
                  ["/settings", nav.settings],
                ] as const
              ).map(([href, label]) => (
                <li key={href}>
                  <Link href={href}>{label}</Link>
                </li>
              ))}
            </ul>
          </nav>
          <p>
            {t.promise} {t.sources} {t.photos}
          </p>
        </div>
      </div>
      {/* the name once more, as wide as the page, standing on its last line */}
      <div aria-hidden className="close-mark">
        <Wordmark />
      </div>
    </footer>
  );
}
