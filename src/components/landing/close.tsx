import { Link } from "@/components/flight/link";
import { Plane } from "lucide-react";
import Image from "next/image";
import { LOGO_LETTERS, LOGO_SIZE, Wordmark } from "@/components/site/wordmark";
import { getMessages } from "@/messages/server";
import campus from "./close-campus.webp";
import { CloseName } from "./close-name";

export async function Close() {
  const messages = await getMessages();
  const t = messages.landing.close;
  const nav = messages.nav;
  return (
    <footer className="close dark">
      <span aria-hidden className="close-stars" />
      <div className="land-wrap">
        <div className="close-ask">
          <h2 className="text-h1">
            {t.title.split(" ").map((word, i) => (
              <span key={i}>
                <span className="close-word" style={{ "--n": i } as React.CSSProperties}>
                  {word}
                </span>{" "}
              </span>
            ))}
          </h2>
          <p className="text-lead text-muted-foreground">{t.lead}</p>
          <Link href="/start" className="land-button land-button-main">
            {t.start}
          </Link>
        </div>
        <div className="close-foot">
          {/* a student on the way to a university. Its sky is cut out, so it stands in this night, behind the arc */}
          <Image src={campus} alt="" sizes="(width >= 64rem) 24rem, 18rem" draggable={false} className="close-campus" />
          <span aria-hidden className="close-flight">
            <Plane className="close-plane" />
          </span>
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
                  ["/privacy", messages.legal.privacy.title],
                  ["/terms", messages.legal.terms.title],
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
      {/* the name once more, as wide as the page: six letters afloat, cut by the waterline like the logo by its horizon */}
      <div aria-hidden className="close-mark">
        <i className="close-wave close-wave-far" />
        <i className="close-wave close-wave-mid" />
        <CloseName>
          {LOGO_LETTERS.map(({ left, width, top, bottom }, n) => (
            <span key={left} className="close-letter" style={{ "--n": n, left: `${(left / LOGO_SIZE.width) * 100}%`, width: `${(width / LOGO_SIZE.width) * 100}%` } as React.CSSProperties}>
              <span className="close-lift">
                <svg viewBox={`${left} 0 ${width} ${LOGO_SIZE.height}`}>
                  <path fill="#2c6791" d={top} />
                  <path fill="#3a86a8" d={bottom} />
                </svg>
              </span>
            </span>
          ))}
        </CloseName>
        <i className="close-wave close-wave-near" />
      </div>
    </footer>
  );
}
