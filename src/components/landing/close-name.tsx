"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The name afloat at the page's end. The letters rise under a pointer or a finger and settle again on a soft spring; a
 * tap sends a wave through all of them. It also tells the footer when it's on the screen, so its sea, plane and
 * stars move only then. Without JavaScript, or with reduced motion, everything stands still in its place.
 */
export function CloseName({ children }: { children: ReactNode }) {
  const name = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = name.current;
    const footer = el?.closest<HTMLElement>(".close");
    if (!el || !footer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const near = new IntersectionObserver((seen) => footer.toggleAttribute("data-live", seen.at(-1)!.isIntersecting)); // the last message is how it is now
    near.observe(footer);

    const letters = [...el.querySelectorAll<HTMLElement>(".close-lift")].map((node) => ({ node, at: 0, speed: 0 }));
    let pointer: number | null = null; // where it is, in letters from the left
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.033) : 0.016;
      last = now;
      let moving = pointer !== null;
      letters.forEach((letter, i) => {
        const goal = pointer === null ? 0 : -16 * Math.exp(-((i + 0.5 - pointer) ** 2) / 0.9); // in % of the name's height
        letter.speed += ((goal - letter.at) * 130 - letter.speed * 11) * dt;
        letter.at += letter.speed * dt;
        if (Math.abs(letter.at - goal) > 0.05 || Math.abs(letter.speed) > 0.2) moving = true;
        letter.node.style.translate = `0 ${letter.at.toFixed(2)}%`;
      });
      frame = moving ? requestAnimationFrame(draw) : 0;
    };
    const wake = () => {
      if (frame) return;
      last = 0;
      frame = requestAnimationFrame(draw);
    };
    const place = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      return ((e.clientX - box.left) / box.width) * letters.length;
    };
    const onMove = (e: PointerEvent) => {
      pointer = place(e);
      wake();
    };
    const onLeave = () => {
      pointer = null;
      wake();
    };
    const waits = new Set<number>();
    const onTap = (e: PointerEvent) => {
      const from = place(e);
      letters.forEach((letter, i) => {
        const wait = window.setTimeout(() => {
          waits.delete(wait);
          letter.speed -= 210;
          wake();
        }, Math.abs(i + 0.5 - from) * 90);
        waits.add(wait);
      });
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("pointercancel", onLeave);
    el.addEventListener("pointerdown", onTap);
    return () => {
      near.disconnect();
      cancelAnimationFrame(frame);
      waits.forEach((wait) => window.clearTimeout(wait));
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointercancel", onLeave);
      el.removeEventListener("pointerdown", onTap);
    };
  }, []);

  return (
    <div ref={name} className="close-name">
      {children}
    </div>
  );
}
