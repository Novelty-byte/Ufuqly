import Image, { type StaticImageData } from "next/image";
import atom from "./scene/atom.webp";
import bell from "./scene/bell.webp";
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

/** What each page is about, as glass objects in the look of the landing page's sun, the page's own width, and any
 * room its text leaves free on the right. */
const SCENES = {
  start: { objects: [globe, plane, cap], width: "48rem", free: "9rem" },
  plan: { objects: [cap, calendar, diploma], width: "72rem" },
  compete: { objects: [trophy, atom, star], width: "64rem" },
  check: { objects: [magnifier, bubble, shield], width: "42rem" },
  us: { objects: [college, coins, coin], width: "48rem" },
  college: { objects: [coins, college, coin], width: "64rem" },
  settings: { objects: [bell, envelope, lock], width: "48rem" },
  scholarship: { objects: [diploma, cap, globe], width: "48rem" },
  share: { objects: [plane, diploma, calendar], width: "48rem" },
};

/** The ground of a student page: a pale morning sky over the horizon, with the page's objects at its edges. */
export function Scene({ of }: { of: keyof typeof SCENES }) {
  const { objects, width, free }: { objects: StaticImageData[]; width: string; free?: string } = SCENES[of];
  return (
    <div aria-hidden className="scene" style={{ "--content": width, "--free": free } as React.CSSProperties}>
      <span className="scene-sea" />
      {objects.map((src, i) => (
        <Image key={src.src} src={src} alt="" unoptimized fetchPriority="low" className={`scene-${"abc"[i]}`} />
      ))}
    </div>
  );
}
