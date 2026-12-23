"use client";

import { useEffect, useRef } from "react";

/** What an object does when the mouse reaches it or a finger taps it. Its slow movement of its own is in globals.css. */
const PLAY: Record<string, { frames: Keyframe[]; ms: number }> = {
  spin: { ms: 1300, frames: [{ transform: "none" }, { transform: "rotate(200deg) scale(1.12)", offset: 0.55 }, { transform: "rotate(360deg)" }] },
  // off over the horizon and back in from the other side
  fly: {
    ms: 1900,
    frames: [
      { transform: "none", opacity: 1 },
      { transform: "translate(-10%, 8%) rotate(5deg)", opacity: 1, offset: 0.14 },
      { transform: "translate(110%, -85%) scale(0.6)", opacity: 0, offset: 0.48 },
      { transform: "translate(-110%, 70%) scale(0.7)", opacity: 0, offset: 0.5 },
      { transform: "none", opacity: 1 },
    ],
  },
  toss: { ms: 1300, frames: [{ transform: "none" }, { transform: "translateY(-48%) rotate(190deg)", offset: 0.45 }, { transform: "translateY(4%) rotate(360deg)", offset: 0.85 }, { transform: "rotate(360deg)" }] },
  sweep: {
    ms: 1700,
    frames: [
      { transform: "none" },
      { transform: "translate(18%, -12%) scale(1.14)", offset: 0.25 },
      { transform: "translate(10%, 16%) scale(1.18)", offset: 0.5 },
      { transform: "translate(-16%, 8%) scale(1.14)", offset: 0.75 },
      { transform: "none" },
    ],
  },
  ring: { ms: 1300, frames: [0, 24, -20, 15, -10, 5, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })) },
  flip: { ms: 1300, frames: [{ transform: "perspective(40rem) rotateY(0)" }, { transform: "perspective(40rem) rotateY(720deg)" }] },
  rock: {
    ms: 1000,
    frames: [
      { transform: "none" },
      { transform: "translateY(-16%) rotate(-9deg)", offset: 0.3 },
      { transform: "translateY(0) rotate(6deg) scale(1.05, 0.95)", offset: 0.6 },
      { transform: "translateY(-4%) rotate(-3deg)", offset: 0.8 },
      { transform: "none" },
    ],
  },
  bob: { ms: 900, frames: [{ transform: "none" }, { transform: "scale(0.9)", offset: 0.2 }, { transform: "scale(1.16) rotate(4deg)", offset: 0.55 }, { transform: "none" }] },
};

/**
 * Makes the page's glass objects answer: they lean a little after the mouse, and one under the mouse or a finger
 * plays its own movement. They stand behind the page, so this listens to the page and never takes a click from it.
 */
export function SceneMotion() {
  const place = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const scene = place.current?.parentElement;
    if (!scene || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const objects = [...scene.querySelectorAll<HTMLElement>("[data-move]")];
    const under = (e: PointerEvent) =>
      objects.find((el) => {
        const box = el.getBoundingClientRect();
        return Math.hypot(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2) < box.width * 0.45;
      });
    const play = (el: HTMLElement) => {
      const picture = el.firstElementChild;
      const { frames, ms } = PLAY[el.dataset.move as string];
      if (!picture || picture.getAnimations().some((a) => a.id === "play")) return;
      picture.animate(frames, { id: "play", duration: ms, easing: "ease-in-out" });
    };
    let last: HTMLElement | undefined;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      scene.style.setProperty("--lean-x", (e.clientX / window.innerWidth - 0.5).toFixed(3));
      scene.style.setProperty("--lean-y", (e.clientY / window.innerHeight - 0.5).toFixed(3));
      // while the mouse is on the page's text, the objects stay calm
      const now = (e.target as Element).closest("main, header, .chat-shell") ? undefined : under(e);
      if (now && now !== last) play(now);
      last = now;
    };
    // a scroll cancels its pointer, so this is a tap or a click
    const onUp = (e: PointerEvent) => {
      if ((e.target as Element).closest("a, button, input, textarea, select, label, summary, dialog, header, article, .chat-shell, .chat-full")) return;
      const hit = under(e);
      if (hit) play(hit);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);
  return <span ref={place} hidden />;
}
