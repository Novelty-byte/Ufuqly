import Link from "next/link";
import { messages } from "@/messages/en";
import { GlassSun } from "./glass-sun";

const t = messages.landing.hero;

/** The headline types itself in. The letters are real text; a screen reader gets the whole line at once. */
function Typed({ text, mark }: { text: string; mark: string }) {
  let n = 0;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="typed">
        {text.split(" ").map((word) => (
          <span key={word}>
            <span className={word === mark ? "typed-word typed-mark" : "typed-word"}>
              {[...word].map((letter, i) => (
                <i key={i} style={{ "--n": n++ } as React.CSSProperties}>
                  {letter}
                </i>
              ))}
            </span>{" "}
          </span>
        ))}
      </span>
    </>
  );
}

/** Night sky over the horizon (ufuq), with the result as a glass sun coming up. */
export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="hero dark">
      <div aria-hidden className="hero-sky">
        <span className="hero-stars" />
        <span className="hero-glow" />
        <GlassSun />
        <span className="hero-sea" />
      </div>
      <div className="hero-text">
        <h1 id="hero-title" className="hero-title">
          <Typed text={t.title} mark={t.mark} />
        </h1>
        <p className="hero-lead">{t.lead}</p>
        <div className="hero-actions">
          <Link href="/start" className="land-button">
            {t.start}
          </Link>
          <a href="#dates" className="land-button land-button-quiet">
            {t.dates}
          </a>
        </div>
      </div>
    </section>
  );
}
