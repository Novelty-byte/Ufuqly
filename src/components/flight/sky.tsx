"use client";
/* eslint-disable @next/next/no-img-element -- pictures of one size, already packed, and all needed at once */

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import cloud from "./cloud.webp";
import { course, mix, steps } from "./course";
import { setPilot } from "./fly";
import nameSea from "./name-sea.webp";
import nameSky from "./name-sky.webp";
import plane1 from "./plane-1.webp";
import plane2 from "./plane-2.webp";
import plane3 from "./plane-3.webp";
import plane4 from "./plane-4.webp";
import sky from "./sky.webp";
import "./flight.css";

/* The flight between two pages (docs/design-notes.md section 10). Two halves of a sky close over the page. A plane
   crosses from the bottom left to the top right, and its trail is the horizon that cuts the logo: the name unfolds
   from it as the plane goes by. Then the sky opens along the trail, over the new page.
   Only transforms and opacity move, all worked out before the start, so the browser's compositor plays them and the
   new page can start up underneath without a stutter. */

/** Milliseconds. The sky closes, and the plane sets off a little after it. The new page is painted when the plane has
    left and nothing moves: painting it holds up everything that does. The sky opens when that is done. */
const CLOSING = 720;
const TAKEOFF = 100;
const PLANE = 1867; // 112 pictures, 60 a second
const OPENING = 1000;
/** The graphics chip needs a moment for the pictures, most of all the first time, and for the new page. The page can't
    see that, so it waits this long, and both moves start slowly: what is still lost then happens out of sight. */
const FIRST = 200;
const AGAIN = 60;
const HOLD = 200;
/** A page that doesn't come: the sky opens anyway. */
const LONGEST = 8000;

/** 112 pictures of the plane, 7 a row, one below the other in four sheets: a single one held up the first moments. In all
    of them the nose points to the right, so that the browser can turn it along the way, and the end of the tail, where
    the trail comes out, is at the same place. */
const SHEETS = [plane1, plane2, plane3, plane4];
const ROW = 7;
const ROWS = 4; // in a sheet
const PICTURES = SHEETS.length * ROWS * ROW;
/** That place, as parts of a picture's width and height. */
const TAIL = [0.0721, 0.5914];
/** The places between the six letters, as parts of the name's picture. */
const CUTS = [0, 0.1925, 0.3237, 0.5194, 0.7276, 0.8121, 1];
/** How far the sky reaches past the screen on either side, in screens, so its ends stay out of sight as it moves. */
const SPARE = 0.2;
/** Where the puffs of cloud stand along the cut, and how large they are. */
const PUFFS = [[-0.02, 1.1], [0.13, 0.8], [0.29, 1], [0.46, 0.75], [0.62, 1.05], [0.8, 0.8], [0.97, 1.15]];
const LETTERS = CUTS.slice(1).map((to, i) => [CUTS[i], to]);

const EASE_CLOSE = "cubic-bezier(0.35, 0.1, 0.25, 1)";
const EASE_OPEN = "cubic-bezier(0.42, 0, 0.42, 1)";
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Until the page on the screen is more than its loading message. */
async function settled() {
  const loading = () => [...document.querySelectorAll('main[aria-busy="true"]')].some((main) => main.checkVisibility());
  for (const until = performance.now() + 2500; performance.now() < until && loading(); ) await wait(60);
}

/** Until the browser has drawn what changed and keeps up again: so many frames in a row on time. The first few after a
    change still are, before the drawing starts. A hidden tab has no frames. */
async function drawn(frames: number, longest: number) {
  const until = performance.now() + longest;
  for (let calm = 0; calm < frames && performance.now() < until; ) {
    const from = performance.now();
    await Promise.race([new Promise(requestAnimationFrame), wait(200)]);
    calm = performance.now() - from < 40 ? calm + 1 : 0;
  }
}

function Half({ part }: { part: "sky" | "sea" }) {
  const name = part === "sky" ? nameSky : nameSea;
  return (
    <div className={`flight-half flight-${part}`}>
      <div className="flight-sheet" style={{ insetInline: `${-100 * SPARE}%` }}>
        <img src={sky.src} alt="" />
      </div>
      <div className="flight-puffs">
        {PUFFS.map(([x, size], i) => (
          <img key={x} src={cloud.src} alt="" style={{ "--size": size, scale: i % 2 ? "-1 1" : undefined } as React.CSSProperties} />
        ))}
      </div>
      <div className="flight-name" style={{ aspectRatio: name.width / name.height }}>
        {LETTERS.map(([from, to]) => (
          <span key={from} style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }}>
            <img src={name.src} alt="" style={{ width: `${100 / (to - from)}%`, left: `${(-100 * from) / (to - from)}%` }} />
          </span>
        ))}
      </div>
    </div>
  );
}

export function Sky() {
  const router = useRouter();
  const [going, startGoing] = useTransition();
  const arrived = useRef<() => void>(undefined);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!going) arrived.current?.();
  }, [going]);

  useEffect(() => {
    const box = root.current;
    if (!box) return;
    const all = (selector: string) => [...box.querySelectorAll<HTMLElement>(selector)];
    const decoded = () => [...box.querySelectorAll("img")].map((img) => img.decode());
    let playing: Animation[] = [];
    let flying = false;
    let first = true;
    let gone = false;

    async function flight(box: HTMLElement, href: string) {
      box.hidden = false;
      const [w, h] = [box.clientWidth, box.clientHeight];
      const craft = box.querySelector(".flight-plane") as HTMLElement;
      const name = box.querySelector(".flight-name") as HTMLElement;
      const { height, way } = course(w, h, craft.offsetWidth, name.offsetWidth, PICTURES);
      const line = steps(70, (t) => [mix(-SPARE, 1 + SPARE, t) * w, height(mix(-SPARE, 1 + SPARE, t) * w)]);
      const cut = (dx = 0, dy = 0) => line.map(([x, y]) => `${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}`).join("L");
      const play = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
        const animation = el.animate(frames, { fill: "both", ...options });
        playing.push(animation);
        return animation.finished;
      };

      const [upper, lower] = ["sky", "sea"].map((part) => box.querySelector(`.flight-${part}`) as HTMLElement);
      // the lower half reaches a little under the upper one, so no hairline shows between them
      (upper.firstElementChild as HTMLElement).style.clipPath = `path("M${cut(SPARE * w)}V${-h}H0Z")`;
      (lower.firstElementChild as HTMLElement).style.clipPath = `path("M${cut(SPARE * w - 2, -2)}V${2 * h}H0Z")`;
      for (const puffs of all(".flight-puffs"))
        PUFFS.forEach(([x], i) => {
          (puffs.children[i] as HTMLElement).style.left = `${x * w}px`;
          (puffs.children[i] as HTMLElement).style.top = `${height(x * w)}px`;
        });
      for (const path of all(".flight-trail path")) path.setAttribute("d", `M${cut()}`);

      // all of it is drawn once where nobody sees it, so that the first moments of the flight aren't spent on that. The
      // browser may have dropped the decoded pictures in the meantime: a slow phone gets the time to decode them again.
      box.style.opacity = "0.01";
      await Promise.all([drawn(3, 300), wait(first ? FIRST : AGAIN), Promise.race([Promise.allSettled(decoded()), wait(600)])]);
      box.style.opacity = "";
      first = false;

      // the two halves meet from the left to the right
      const away = { upper: ["translate(-4%, -108%) rotate(-7deg)", "translate(5%, -112%) rotate(9deg)"], lower: ["translate(4%, 108%) rotate(7deg)", "translate(-5%, 112%) rotate(-9deg)"] };
      const close = { duration: CLOSING, easing: EASE_CLOSE };
      const closed = Promise.all([play(upper, [{ transform: away.upper[0] }, { transform: "none" }], close), play(lower, [{ transform: away.lower[0] }, { transform: "none" }], close)]);
      for (const puffs of all(".flight-puffs")) play(puffs, [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: CLOSING + 240 });

      // the plane, held by its tail, its turning pictures, and the trail, uncovered up to the tail
      const flyBy = { delay: TAKEOFF, duration: PLANE };
      const crossed = play(
        craft,
        way.map(({ x, nose, size }) => ({ transform: `translate(${x}px, ${height(x)}px) rotate(${nose}rad) scale(${size}) translate(${-100 * TAIL[0]}%, ${-100 * TAIL[1]}%)` })),
        flyBy,
      );
      const pictures = steps(PICTURES, (t) => {
        const n = Math.min(PICTURES - 1, Math.round(t * PICTURES));
        return { transform: `translate(${(-100 * (n % ROW)) / ROW}%, ${(-100 * Math.floor(n / ROW)) / ROWS}%)`, easing: "step-end" };
      });
      for (const sheet of craft.children) play(sheet, pictures, flyBy);
      const trail = box.querySelector(".flight-trail") as HTMLElement;
      const uncovered = way.map(({ x }) => Math.min(0, x - w));
      play(trail, uncovered.map((x) => ({ transform: `translateX(${x}px)` })), flyBy);
      play(trail.firstElementChild as Element, uncovered.map((x) => ({ transform: `translateX(${-x}px)` })), flyBy);

      // each letter unfolds from the line when the plane has gone by
      const passes = (x: number) => TAKEOFF + (PLANE * way.findIndex((moment) => moment.x > x)) / PICTURES;
      for (const [half, from] of [[upper, "translateY(102%)"], [lower, "translateY(-102%)"]] as const)
        half.querySelectorAll(".flight-name img").forEach((letter, i) => {
          const x = name.offsetLeft + mix(LETTERS[i][0], LETTERS[i][1], 0.5) * name.offsetWidth;
          play(letter, [{ transform: from }, { transform: "none" }], { delay: passes(x) - 130, duration: 540, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
        });

      // clouds nearer than the plane go by the other way, faster
      all(".flight-near").forEach((near, i) =>
        play(near, [{ transform: `translateX(${w * 1.1}px)`, opacity: 1 }, { opacity: 1, offset: 0.8 }, { transform: `translateX(${-near.offsetWidth - w * 0.1}px)`, opacity: 0 }], { delay: 60 + i * 200, duration: 1580 - i * 200, easing: "linear" }),
      );

      // under the closed sky, the next page
      await closed;
      document.documentElement.dataset.covered = ""; // flight.css
      const page = new Promise<void>((done) => {
        arrived.current = done;
      });
      startGoing(() => router.push(href));
      await Promise.all([crossed, Promise.race([page.then(settled), wait(LONGEST)])]);
      delete document.documentElement.dataset.covered;
      await Promise.all([drawn(10, 1200), wait(HOLD)]);

      // the sky opens along the trail, behind the plane
      const open = { duration: OPENING, easing: EASE_OPEN };
      for (const puffs of all(".flight-puffs")) play(puffs, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
      play(trail, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 });
      await Promise.all([play(upper, [{ transform: "none" }, { transform: away.upper[1] }], open), play(lower, [{ transform: "none" }, { transform: away.lower[1] }], open)]);
    }

    const pilot = (href: string) => {
      if (flying) return true; // one flight at a time
      if (new URL(href, location.href).pathname === location.pathname || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
      flying = true;
      void flight(box, href).finally(() => {
        box.hidden = true;
        delete document.documentElement.dataset.covered;
        for (const animation of playing) animation.cancel();
        playing = [];
        flying = false;
      });
      return true;
    };
    // ready when every picture is loaded and decoded; if one fails, links go the plain way
    Promise.all(decoded()).then(
      () => gone || setPilot(pilot),
      () => {},
    );
    return () => {
      gone = true;
      setPilot(null);
    };
  }, [router]);

  return (
    <div ref={root} hidden aria-hidden className="flight">
      <Half part="sea" />
      <Half part="sky" />
      <div className="flight-trail">
        <svg>
          <path />
          <path />
        </svg>
      </div>
      <div className="flight-plane">
        {SHEETS.map((sheet, i) => (
          <img key={sheet.src} src={sheet.src} alt="" style={{ top: `${i * ROWS * 100}%` }} />
        ))}
      </div>
      <img src={cloud.src} alt="" className="flight-near" />
      <img src={cloud.src} alt="" className="flight-near" />
    </div>
  );
}
