"use client";
/* eslint-disable @next/next/no-img-element -- pictures of one size, already packed, and all needed at once */

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import cloud from "./cloud.webp";
import { setPilot } from "./fly";
import nameSea from "./name-sea.webp";
import nameSky from "./name-sky.webp";
import plane from "./plane.webp";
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
const TAKEOFF = 220;
const PLANE = 1550;
const OPENING = 1000;
/** The graphics chip needs a moment for the pictures, most of all the first time, and for the new page. The page can't
    see that, so it waits this long, and both moves start slowly: what is still lost then happens out of sight. */
const FIRST = 130;
const AGAIN = 60;
const HOLD = 200;
/** A page that doesn't come: the sky opens anyway. */
const LONGEST = 8000;

/** plane.webp: 49 pictures of the plane, 7 a row, as it comes in, levels out and banks away. */
const ROW = 7;
/** Where the end of the tail is, in every fourth picture, as parts of its width and height. The trail comes out of it. */
const TAIL = [[0.112, 0.7], [0.092, 0.692], [0.074, 0.683], [0.058, 0.673], [0.045, 0.666], [0.034, 0.662], [0.027, 0.665], [0.023, 0.681], [0.022, 0.712], [0.026, 0.755], [0.034, 0.805], [0.046, 0.856], [0.063, 0.903]];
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
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const steps = <T,>(n: number, make: (t: number) => T) => Array.from({ length: n + 1 }, (_, i) => make(i / n));

/** The way of the plane's tail over a screen of this size: level under the whole name, so the sky covers no part of it, and climbing at both ends. */
function course(w: number, h: number, plane: number, name: number) {
  const climb = Math.min(h, w * 1.9); // from corner to corner, unless the screen is so tall that the plane would stand on its tail
  const level = name / w;
  const height = (x: number) => {
    const side = (2 * x) / w - 1;
    return h / 2 - Math.sign(side) * (climb / 2) * (Math.max(0, Math.abs(side) - level) / (1 - level)) ** 1.45;
  };
  // how far each point is along the way: the plane flies at one speed, also where it climbs
  const points = steps(300, (t) => mix(-1, 1.6, t) * w);
  const far = [0];
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i] - points[i - 1], height(points[i]) - height(points[i - 1])));
  const along = (x: number) => far[points.findIndex((p) => p >= x)];
  const [from, to] = [along(0) - plane * 0.8, along(w) + plane * 0.12]; // out of sight at both ends
  const at = (t: number) => {
    const i = far.findIndex((f) => f >= mix(from, to, t));
    return mix(points[i - 1], points[i], (mix(from, to, t) - far[i - 1]) / (far[i] - far[i - 1]));
  };
  return { height, at };
}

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
    let playing: Animation[] = [];
    let flying = false;
    let first = true;
    let gone = false;

    async function flight(box: HTMLElement, href: string) {
      box.hidden = false;
      const [w, h] = [box.clientWidth, box.clientHeight];
      const craft = box.querySelector(".flight-plane") as HTMLElement;
      const name = box.querySelector(".flight-name") as HTMLElement;
      const { height, at } = course(w, h, craft.offsetWidth, name.offsetWidth);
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

      // all of it is drawn once where nobody sees it, so that the first moments of the flight aren't spent on that
      box.style.opacity = "0.01";
      await Promise.all([drawn(3, 300), wait(first ? FIRST : AGAIN)]);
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
        steps(48, (t) => {
          const x = at(t);
          const slope = (height(x + 4) - height(x - 4)) / 8;
          const n = Math.min(TAIL.length - 2, Math.floor(t * (TAIL.length - 1)));
          const [left, top] = TAIL[n].map((from, i) => -100 * mix(from, TAIL[n + 1][i], t * (TAIL.length - 1) - n));
          return { transform: `translate(${x}px, ${height(x)}px) rotate(${Math.atan(slope) * 0.62}rad) scale(${mix(t < 0.5 ? 0.74 : 0.6, 1, Math.sin(Math.PI * t))}) translate(${left}%, ${top}%)` };
        }),
        flyBy,
      );
      const count = ROW * ROW;
      play(
        craft.firstElementChild as Element,
        steps(count, (t) => {
          const n = Math.min(count - 1, Math.round(t * count));
          return { transform: `translate(${(-100 * (n % ROW)) / ROW}%, ${(-100 * Math.floor(n / ROW)) / ROW}%)`, easing: "step-end" };
        }),
        flyBy,
      );
      const trail = box.querySelector(".flight-trail") as HTMLElement;
      const uncovered = steps(48, (t) => Math.min(0, at(t) - w));
      play(trail, uncovered.map((x) => ({ transform: `translateX(${x}px)` })), flyBy);
      play(trail.firstElementChild as Element, uncovered.map((x) => ({ transform: `translateX(${-x}px)` })), flyBy);

      // each letter unfolds from the line when the plane has gone by
      const passes = (x: number) => TAKEOFF + PLANE * (steps(100, (t) => t).find((t) => at(t) > x) ?? 1);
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
    Promise.all([...box.querySelectorAll("img")].map((img) => img.decode())).then(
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
        <img src={plane.src} alt="" />
      </div>
      <img src={cloud.src} alt="" className="flight-near" />
      <img src={cloud.src} alt="" className="flight-near" />
    </div>
  );
}
