"use client";

import { useEffect } from "react";

/** Waits for a quiet moment, so the parts below start one by one and not as one long task. */
const quiet = () => new Promise<void>((done) => (window.requestIdleCallback ? window.requestIdleCallback(() => done(), { timeout: 1000 }) : window.setTimeout(done, 50)));

/**
 * Smooth scrolling (Lenis, on this page only) and the two moments that follow the scroll: the columns rise, and the
 * horizon opens over the pitch. Loaded after the page works, and never with reduced motion: then everything is
 * already in its final place (landing.css).
 */
export function LandingMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let stop: (() => void) | undefined;
    let gone = false;
    (async () => {
      const [{ default: Lenis }, { default: gsap }] = await Promise.all([import("lenis"), import("gsap")]);
      // landing.css leaves the parts below the screen out at first: lay them out one by one, then measure them
      for (const part of document.querySelectorAll<HTMLElement>(".dates, .boards, .pitch, .services, .story, .close")) {
        await quiet();
        part.style.contentVisibility = "visible";
      }
      await quiet();
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      await quiet();
      if (gone) return;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({ autoRaf: false, anchors: true, stopInertiaOnNavigate: true });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      const scenes = gsap.context(() => {});
      stop = () => {
        scenes.revert();
        document.querySelector<HTMLElement>(".pitch-day")?.style.removeProperty("clip-path");
        gsap.ticker.remove(tick);
        gsap.ticker.lagSmoothing(500, 33);
        lenis.destroy();
      };

      await quiet();
      if (gone) return;
      scenes.add(() => {
        // already on the screen, because this started late: they stay as they are
        if ((document.querySelector(".columns")?.getBoundingClientRect().top ?? 0) < window.innerHeight * 0.78) return;
        gsap.from(".column-bar", {
          scaleY: 0.04,
          duration: 1.1,
          ease: "expo.out",
          stagger: 0.09,
          scrollTrigger: { trigger: ".columns", start: "top 78%", once: true },
        });
        gsap.from(".column-date, .column-name", { opacity: 0, y: 10, duration: 0.5, ease: "power2.out", stagger: 0.045, delay: 0.35, scrollTrigger: { trigger: ".columns", start: "top 78%", once: true } });
      });

      await quiet();
      if (gone) return;
      scenes.add(() => {
        const open = { by: 0 };
        const day = document.querySelector<HTMLElement>(".pitch-day");
        const height = (part: string) => document.querySelector<HTMLElement>(part)?.offsetHeight ?? 0;
        // for as long as the stage stays: on a short phone it is taller than the screen, and its end scrolls by after that
        const stays = () => `+=${height(".pitch") - height(".pitch-stage")}`;
        const draw = () => {
          const side = `calc(${50 * (1 - open.by)}% - 1px)`;
          // a short line at first; it reaches both edges a third of the way
          const short = Math.max(0, 1 - open.by * 3);
          if (day) day.style.clipPath = open.by >= 1 ? "none" : `inset(${side} ${14 * short}% ${side} ${14 * short}% round ${28 * (1 - open.by)}px)`;
        };
        const opening = gsap
          .timeline({ scrollTrigger: { trigger: ".pitch", start: "top top", end: stays, scrub: 0.4 } })
          .to({}, { duration: 0.12 })
          .to(open, { by: 1, duration: 0.6, ease: "power2.inOut", onUpdate: draw }, 0.12)
          .to(".pitch-night > p", { yPercent: -60, opacity: 0, duration: 0.3, ease: "none" }, 0.14)
          .from(".pitch-day .land-wrap", { y: 40, duration: 0.6, ease: "power2.out" }, 0.12)
          .from(".pitch-sun", { yPercent: 70, duration: 0.35, ease: "power2.out" }, 0.42)
          .to({}, { duration: 0.2 });
        // it starts from where the visitor already is, not from the closed line
        const place = opening.scrollTrigger;
        place?.refresh();
        place?.getTween()?.progress(1);
        opening.progress(place?.progress ?? 0);
        draw();
      });
    })();
    return () => {
      gone = true;
      stop?.();
    };
  }, []);
  return null;
}
