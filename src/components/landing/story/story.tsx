import { Shantell_Sans } from "next/font/google";
import Image from "next/image";
import { getMessages } from "@/messages/server";
import search from "./stills/1.webp";
import tabs from "./stills/2.webp";
import found from "./stills/3.webp";
import plan from "./stills/4.webp";
import gate from "./stills/5.webp";
import wave from "./stills/6.webp";
import flight from "./stills/7.webp";
import { StoryFilm } from "./story-film";

// a comic's hand lettering, for the captions and the sounds. Only this section uses it, so it isn't fetched before
const comic = Shantell_Sans({ variable: "--font-comic", subsets: ["latin"], weight: "700", display: "swap", preload: false });
const STILLS = [search, tabs, found, plan, gate, wave, flight];

/**
 * One student's way from forty tabs to a boarding pass, told as a comic while the visitor scrolls. The pictures move
 * (story-film.tsx), the captions are part of the page. With reduced motion it is a printed page
 * of the same comic (landing.css).
 */
export async function Story() {
  const t = (await getMessages()).landing.story;
  return (
    <section aria-labelledby="story-title" className={`story ${comic.variable}`}>
      <div className="story-stage">
        <h2 id="story-title" className="text-h1">
          {t.title}
        </h2>
        <ol>
          {t.scenes.map((caption, i) => (
            <li key={caption} data-on={i === 0 || undefined}>
              <Image src={STILLS[i]} alt="" sizes="100vw" />
              <p className="story-caption">{caption}</p>
            </li>
          ))}
        </ol>
        <StoryFilm />
      </div>
    </section>
  );
}
