import Image, { type StaticImageData } from "next/image";
import atom from "./scene/atom.webp";
import bell from "./scene/bell.webp";
import book from "./scene/book.webp";
import bubble from "./scene/bubble.webp";
import calendar from "./scene/calendar.webp";
import cap from "./scene/cap.webp";
import coin from "./scene/coin.webp";
import coins from "./scene/coins.webp";
import college from "./scene/college.webp";
import diploma from "./scene/diploma.webp";
import envelope from "./scene/envelope.webp";
import globe from "./scene/globe.webp";
import lock from "./scene/lock.webp";
import magnifier from "./scene/magnifier.webp";
import plane from "./scene/plane.webp";
import shield from "./scene/shield.webp";
import star from "./scene/star.webp";
import trophy from "./scene/trophy.webp";
import { SceneMotion } from "./scene-motion";

/** Each glass object and how it moves (globals.css and scene-motion.tsx). */
const OBJECTS = {
  atom: [atom, "spin"],
  bell: [bell, "ring"],
  book: [book, "rock"],
  bubble: [bubble, "bob"],
  calendar: [calendar, "rock"],
  cap: [cap, "toss"],
  coin: [coin, "flip"],
  coins: [coins, "rock"],
  college: [college, "rock"],
  diploma: [diploma, "toss"],
  envelope: [envelope, "fly"],
  globe: [globe, "spin"],
  lock: [lock, "bob"],
  magnifier: [magnifier, "sweep"],
  plane: [plane, "fly"],
  shield: [shield, "bob"],
  star: [star, "spin"],
  trophy: [trophy, "rock"],
} satisfies Record<string, [StaticImageData, string]>;

/** What each page is about, as three objects, and the page's own width. The chat page places its own (globals.css). */
const SCENES: Record<string, { objects: (keyof typeof OBJECTS)[]; width: string }> = {
  start: { objects: ["globe", "plane", "book"], width: "71rem" },
  plan: { objects: ["cap", "calendar", "diploma"], width: "72rem" },
  saved: { objects: ["calendar", "cap", "trophy"], width: "72rem" },
  compete: { objects: ["trophy", "atom", "star"], width: "64rem" },
  check: { objects: ["magnifier", "bubble", "shield"], width: "42rem" },
  us: { objects: ["college", "coins", "coin"], width: "48rem" },
  college: { objects: ["coins", "college", "book"], width: "64rem" },
  settings: { objects: ["bell", "envelope", "lock"], width: "48rem" },
  scholarship: { objects: ["diploma", "cap", "book"], width: "48rem" },
  share: { objects: ["plane", "diploma", "calendar"], width: "48rem" },
};

/** The ground of a student page: a pale morning sky over the horizon, with the page's objects at its edges. */
export function Scene({ of }: { of: string }) {
  const { objects, width } = SCENES[of];
  return (
    <div aria-hidden className="scene" data-scene={of} style={{ "--content": width } as React.CSSProperties}>
      <span className="scene-sea" />
      {objects.map((name, i) => {
        const [src, move] = OBJECTS[name];
        return (
          <span key={name} data-move={move} className={`scene-object scene-${"abc"[i]}`}>
            <Image src={src} alt="" unoptimized fetchPriority="low" />
          </span>
        );
      })}
      <SceneMotion />
    </div>
  );
}
