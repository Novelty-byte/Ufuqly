"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import still from "./sun.webp";

/**
 * The glass sun. The still picture is part of the page; the live one (WebGL) replaces it once the page has
 * loaded and the browser is idle. Without WebGL, with reduced motion or with data saving on, the picture stays.
 */
export function GlassSun() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = canvas.current;
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!el || saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let stop: (() => void) | undefined;
    let gone = false;
    const start = async () => {
      try {
        const { mountSun } = await import("./sun-scene");
        if (gone) return;
        stop = await mountSun(el, setLive);
        if (gone) stop();
      } catch {
        // No WebGL, or the file didn't arrive: the picture stays.
      }
    };
    const whenIdle = () => (window.requestIdleCallback ? window.requestIdleCallback(start, { timeout: 4000 }) : window.setTimeout(start, 600));
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });
    return () => {
      gone = true;
      window.removeEventListener("load", whenIdle);
      stop?.();
    };
  }, []);

  return (
    <span className="sun" data-live={live || undefined}>
      <Image src={still} alt="" priority sizes="(width >= 64rem) 22rem, 15rem" />
      <canvas ref={canvas} />
    </span>
  );
}
