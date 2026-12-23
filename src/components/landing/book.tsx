"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useMessages } from "@/messages/client/context";
import still from "./book.webp";

const FIRST_SIGNS = ["pointermove", "pointerdown", "touchstart", "scroll", "keydown"] as const;

/**
 * The Ufuqly book. A still picture is part of the page; at the visitor's first move, touch, scroll or key the live
 * book takes its place, so it never holds up the page's loading. Without WebGL the picture stays.
 */
export function Book() {
  const messages = useMessages();
  const handle = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    const off = () => FIRST_SIGNS.forEach((name) => window.removeEventListener(name, start));
    const start = async () => {
      off();
      try {
        const { mountBook } = await import("./book-scene");
        if (gone || !canvas.current || !handle.current) return;
        stop = await mountBook(canvas.current, handle.current, setLive);
        if (gone) stop();
      } catch {
        // No WebGL, or a file didn't arrive: the picture stays.
      }
    };
    FIRST_SIGNS.forEach((name) => window.addEventListener(name, start, { passive: true }));
    return () => {
      gone = true;
      off();
      stop?.();
    };
  }, []);

  return (
    <button
      ref={handle}
      type="button"
      aria-label={messages.landing.hero.book}
      className="hero-book"
      data-live={live || undefined}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
    >
      <span className="hero-book-view">
        <Image src={still} alt="" loading="eager" draggable={false} sizes="(width >= 40rem) 26rem, 15rem" />
        <canvas ref={canvas} />
      </span>
    </button>
  );
}
