"use client";

import { useEffect, useRef } from "react";
import { useMessages } from "@/messages/client/context";
import { END, SCENES, UPRIGHT } from "./film";

const frame = () => new Promise<number>(requestAnimationFrame);
/** Waits for a quiet moment, so getting ready never holds up the scrolling. */
const quiet = () => new Promise<void>((done) => (window.requestIdleCallback ? window.requestIdleCallback(() => done(), { timeout: 300 }) : window.setTimeout(done, 60)));
/** One moment of each place and of each change between two. Drawn once unseen, they start without a stop later. */
const MOMENTS = [0.6, 1.95, 3.6, 4.6, 5.3, 6.2, 6.8, 7.9, 8.5];
/** The film never draws more points than this: about what a small laptop's own graphics can do. */
const MOST = 2_300_000;
/** A picture may take this long, in milliseconds: of the 16.7 between two, the page and the browser need some too. */
const ENOUGH = 10;

/**
 * Plays the story: the page's scroll is its time. Everything is fetched and made ready once the page itself is there and
 * quiet, at the latest five screens before it's needed. A place that isn't there yet, and every place without WebGL, has its
 * still picture instead. It draws only while it's on the screen, and with fewer points where the computer can't keep up.
 */
export function StoryFilm() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useMessages().landing.story.film;

  useEffect(() => {
    const el = canvas.current;
    const stage = el?.parentElement;
    const section = stage?.parentElement;
    // landing.css asks the same: where this isn't so, the comic is a printed page
    if (!el || !stage || !section || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const scenes = [...stage.querySelectorAll("li")];
    const captions = [...stage.querySelectorAll<HTMLElement>(".story-caption")];
    type Film = Awaited<ReturnType<(typeof import("./stage"))["mountStory"]>>;
    let film: Film | undefined;
    let started = false;
    let turn = 0; // which time the film is being made: again after the graphics card was taken away
    let gone = false;
    let next = 0;
    let t = 0;
    let scene = 0;
    let before = 0; // the time of the last frame
    let moved = 0; // when the film last moved with the scroll
    let waits: number[] = []; // how long the last pictures took
    let least = Infinity; // how long this screen takes for one at best
    let fine = 1; // how many points across for each that the screen would have
    let changed = 0; // when that was last changed, or a picture last came late
    let rest = 20_000; // how long all has to go well before it tries more points again
    let tried = false;
    let part = 1; // how much of the screen's height the scenes take

    const fit = () => {
      const { clientWidth: w, clientHeight: h } = stage;
      const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(MOST / (w * h))) * fine;
      const [wide, high] = [Math.round(w * ratio), Math.round(h * ratio)];
      if (el.width !== wide) el.width = wide;
      if (el.height !== high) el.height = high;
      // on an upright screen the captions stand under the scene, higher up where the browser's own bars need room
      part = h > w ? Math.min(1, w / (UPRIGHT * h), ...captions.map((c) => c.offsetTop / (0.78 * h))) : 1;
    };
    const draw = (now: number) => {
      const live = !!film?.has(t);
      if (live) film!.draw(t, now / 1000, part);
      if (live !== !!stage.dataset.live) {
        if (live) stage.dataset.live = "true";
        else delete stage.dataset.live;
      }
    };
    const loop = (now: number) => {
      next = requestAnimationFrame(loop);
      const wait = now - before;
      const top = section.getBoundingClientRect().top;
      const goal = Math.max(0, (-top * END) / (section.offsetHeight - stage.offsetHeight));
      const far = goal - t;
      if (Math.abs(far) > 0.0006) moved = now;
      // standing still he only breathes and types: half as many pictures do
      else if (now - moved > 400 && wait < 28) return;
      before = now;
      // a soft follow, so a mouse wheel's steps don't show, and a closer one the faster it goes; a jump across the page is a cut
      t = Math.abs(far) > 1.5 ? goal : t + far * (1 - Math.exp((-Math.min(wait, 100) / 70) * (1 + 4 * Math.abs(far))));
      const at = SCENES.findIndex((to) => t < to);
      if (at !== scene) {
        scenes[scene].removeAttribute("data-on");
        scenes[at].setAttribute("data-on", "true");
        scene = at;
      }
      if (film && now - moved < 200) waits.push(wait);
      if (waits.length === 30) {
        const late = waits.filter((ms) => ms > 1.5 * least).length;
        const usual = waits.reduce((sum, ms) => sum + ms) / waits.length;
        waits = [];
        if (late > 3) {
          changed = now;
          // more points were too many after all: the next try waits longer
          if (tried) rest *= 4;
          tried = false;
          if (fine > 0.5) {
            fine = Math.max(0.5, fine * Math.min(0.9, Math.max(0.7, least / usual)));
            fit();
          }
        }
      } else if (fine < 1 && now - moved > 1000 && now - changed > rest) {
        // only while nothing moves: a picture that gets sharp and blurred again on the way is worse than either
        fine = Math.min(1, fine * 1.25);
        changed = now;
        tried = true;
        fit();
      }
      draw(now);
    };
    const play = new IntersectionObserver(([{ isIntersecting }]) => {
      cancelAnimationFrame(next);
      before = moved = performance.now();
      if (isIntersecting) next = requestAnimationFrame(loop);
    });
    play.observe(section);
    // a canvas is empty after it changes size, so it's drawn again before anyone sees that
    const size = new ResizeObserver(() => {
      fit();
      draw(performance.now());
    });

    const make = async () => {
      const mine = ++turn;
      const [{ mountStory }, { files, STORY_LAMPS }] = await Promise.all([import("./stage"), import("./files")]);
      const style = getComputedStyle(section);
      const [head, body, comic] = ["--font-display", "--font-text", "--font-comic"].map((name) => style.getPropertyValue(name));
      await Promise.allSettled([`600 40px ${head}`, `600 40px ${body}`, `700 40px ${comic}`].map((font) => document.fonts.load(font)));
      await quiet();
      if (gone) return;
      size.observe(stage);
      fit();
      const made = await mountStory(el, files, STORY_LAMPS, text, { head, body, comic }, t);
      if (gone) return made.stop();
      if (mine !== turn) return;
      const seen = new Set<number>();
      let slowest = 0;
      const rehearse = async () => {
        for (const time of MOMENTS) {
          if (seen.has(time) || !made.has(time)) continue;
          seen.add(time);
          await quiet();
          if (gone || mine !== turn) return;
          // nobody may see these: each time the right one goes over it before the screen shows it
          made.draw(time, 0, part);
          draw(performance.now());
          await frame();
          await quiet();
          if (gone || mine !== turn) return;
          slowest = Math.max(slowest, made.took(time, part));
          draw(performance.now());
        }
        if (slowest > ENOUGH) {
          fine = Math.max(0.5, fine * Math.sqrt(ENOUGH / slowest));
          changed = performance.now();
          slowest = 0;
          fit();
          draw(performance.now());
        }
      };
      await rehearse();
      // a phone that saves power shows 30 pictures a second: fewer points wouldn't make it faster
      for (let i = 0, last = await frame(); i < 6; i++) {
        const now = await frame();
        least = Math.min(least, now - last);
        last = now;
      }
      least = Math.max(least, 16.7);
      if (gone || mine !== turn) return;
      film = made;
      await made.all;
      await rehearse();
    };
    // A visitor who saves data, no WebGL, or a file that didn't arrive: the still pictures stay.
    const { connection } = navigator as { connection?: { saveData?: boolean; effectiveType?: string } };
    const start = () => {
      if (started || gone || connection?.saveData) return;
      started = true;
      make().catch(() => {});
    };
    const near = new IntersectionObserver(([{ isIntersecting }]) => isIntersecting && start(), { rootMargin: "500% 0px" });
    near.observe(section);
    let later = 0;
    const loaded = () => {
      later = window.setTimeout(() => quiet().then(start), 1500);
    };
    if (!connection?.effectiveType?.includes("2g")) {
      if (document.readyState === "complete") loaded();
      else window.addEventListener("load", loaded, { once: true });
    }
    // the graphics card was taken away: the still pictures stand in, and the film is made again when it's back
    const lost = (event: Event) => {
      event.preventDefault();
      turn++;
      film = undefined;
      delete stage.dataset.live;
    };
    const back = () => void make().catch(() => {});
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", back);
    return () => {
      gone = true;
      cancelAnimationFrame(next);
      clearTimeout(later);
      window.removeEventListener("load", loaded);
      play.disconnect();
      near.disconnect();
      size.disconnect();
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", back);
      delete stage.dataset.live;
      film?.stop();
    };
  }, [text]);

  return <canvas ref={canvas} aria-hidden />;
}
