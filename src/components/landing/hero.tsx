import { Link } from "@/components/flight/link";
import { getMessages } from "@/messages/server";
import { Book } from "./book";
import phone from "./hero-phone.webp";
import wide from "./hero-wide.webp";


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

/** A plane over the clouds going over into a traveller with a bag, in one dusk blue, behind the horizon (ufuq).
 * Two real photos, blended into one small picture for laptops and one for phones (docs/design-notes.md section 7). */
export async function Hero() {
  const messages = await getMessages();
  const t = messages.landing.hero;
  return (
    <section aria-labelledby="hero-title" className="hero dark">
      <div className="hero-sky">
        <picture>
          <source media="(width >= 64rem)" srcSet={wide.src} width={wide.width} height={wide.height} />
          <img src={phone.src} width={phone.width} height={phone.height} alt="" fetchPriority="high" className="hero-photo" />
        </picture>
        <span className="hero-shade" />
        <span className="hero-sea" />
      </div>
      <div className="hero-text">
        <h1 id="hero-title" className="hero-title">
          <Typed text={t.title} mark={t.mark} />
        </h1>
        <p className="hero-lead">{t.lead}</p>
        <div className="hero-actions">
          <Link href="/start" className="land-button land-button-main scribbled">
            <svg aria-hidden viewBox="0 0 200 58" preserveAspectRatio="none">
              <path
                pathLength="1"
                d="M27 5C21 14 14 23 10 33C26 25 44 14 60 6C52 19 41 32 34 44C54 33 76 19 95 9C86 23 74 38 66 51C88 39 110 25 130 15C121 27 109 41 101 54C121 44 143 32 161 23C153 33 143 45 136 55C152 49 171 41 188 34"
              />
            </svg>
            <span>{t.start}</span>
          </Link>
          <Link href="/example" className="hero-link">
            {t.example}
          </Link>
          <a href="#dates" className="hero-link">
            {t.dates}
          </a>
        </div>
        {/* all the room left between the buttons and the chat's launcher: the book turns inside it, whatever the screen */}
        <div className="hero-stage">
          <div className="hero-room">
            <Book />
          </div>
        </div>
        <p className="hero-for">{t.for}</p>
      </div>
    </section>
  );
}
