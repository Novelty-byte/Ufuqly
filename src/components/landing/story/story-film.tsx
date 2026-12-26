"use client";

import { useEffect, useRef } from "react";
import { useMessages } from "@/messages/client/context";
import { END, SCENES, UPRIGHT } from "./film";

const frame = () => new Promise<number>(requestAnimationFrame);
/** Waits for a quiet moment, so getting ready never holds up the scrolling. */
const quiet = () => new Promise<void>((done) => (window.requestIdleCallback ? window.requestIdleCallback(() => done(), { timeout: 300 }) : window.setTimeout(done, 60)));
/** One moment of each place and of each change between two. Drawn once unseen, they start without a stop later. */
const FIRST = [0.6, 1.95, 3.6];
const THEN = [4.6, 5.3, 6.2, 6.8, 7.9, 8.5];
/** The film never draws more points than this: about what a small laptop's own graphics can do. */
const MOST = 2_300_000;

/**
 * Plays the story: the page's scroll is its time. Everything is fetched and made ready five screens before it's
 * needed; until then, and without WebGL, the scenes' still pictures stand there. It draws only while it's on the
 * screen, and with fewer points where the computer can't keep up.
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
    let film: Awaited<ReturnType<(typeof import("./stage"))["mountStory"]>> | undefined;
    let ready = false;
    let gone = false;
    let next = 0;
    let t = 0;
    let scene = 0;
    let before = 0; // the time of the last frame
    let moved = 0; // when the film last moved with the scroll
    let waits: number[] = []; // how long the last pictures took
    let least = Infinity; // how long this screen takes for one at best
    let fine = 1; // how many points across for each that the screen would have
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
      if (!film || !ready) return;
      film.draw(t, now / 1000, part);
      stage.dataset.live = "true";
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
      // a soft follow, so a mouse wheel's steps don't show; a jump across the page is a cut
      t = Math.abs(far) > 1.5 ? goal : t + far * (1 - Math.exp(-Math.min(wait, 100) / 70));
      const at = SCENES.findIndex((to) => t < to);
      if (at !== scene) {
        scenes[scene].removeAttribute("data-on");
        scenes[at].setAttribute("data-on", "true");
        scene = at;
      }
      if (ready && now - moved < 200) waits.push(wait);
      if (waits.length === 20) {
        const usual = waits.sort((a, b) => a - b)[10];
        waits = [];
        if (usual > 1.2 * least && fine > 0.5) {
          fine = Math.max(0.5, fine * Math.max(0.6, Math.sqrt(least / usual)));
          fit();
        }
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

    const prepare = async () => {
      const [{ mountStory }, { files, STORY_LAMPS }] = await Promise.all([import("./stage"), import("./files")]);
      const style = getComputedStyle(section);
      const [head, body, comic] = ["--font-display", "--font-text", "--font-comic"].map((name) => style.getPropertyValue(name));
      await Promise.allSettled([`600 40px ${head}`, `600 40px ${body}`, `700 40px ${comic}`].map((font) => document.fonts.load(font)));
      await quiet();
      if (gone) return;
      size.observe(stage);
      fit();
      film = await mountStory(el, files, STORY_LAMPS, text, { head, body, comic });
      if (gone) return film.stop();
      const rehearse = async (times: number[]) => {
        for (const time of times) {
          await quiet();
          if (gone) return;
          film?.draw(time, 0, part);
        }
      };
      await rehearse(FIRST);
      // a phone that saves power shows 30 pictures a second: fewer points wouldn't make it faster
      for (let i = 0, last = await frame(); i < 6; i++) {
        const now = await frame();
        least = Math.min(least, now - last);
        last = now;
      }
      least = Math.max(least, 16.7);
      ready = true;
      await film.all;
      await rehearse(THEN);
    };
    const near = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        if (!isIntersecting) return;
        near.disconnect();
        // A visitor who saves data, no WebGL, or a file that didn't arrive: the still pictures stay.
        const saves = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
        if (!saves) prepare().catch(() => {});
      },
      { rootMargin: "500% 0px" },
    );
    near.observe(section);
    // the graphics card was taken away: back to the still pictures
    const lost = () => {
      ready = false;
      delete stage.dataset.live;
    };
    el.addEventListener("webglcontextlost", lost);
    return () => {
      gone = true;
      cancelAnimationFrame(next);
      play.disconnect();
      near.disconnect();
      size.disconnect();
      el.removeEventListener("webglcontextlost", lost);
      delete stage.dataset.live;
      film?.stop();
    };
  }, [text]);

  return <canvas ref={canvas} aria-hidden />;
}
