"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const Sky = dynamic(() => import("./sky").then((m) => m.Sky), { ssr: false });

/** Loads the flight between pages after the page itself, and never for a visitor who asked for less motion or less data. */
export function Flight() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const saves = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saves || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const load = () => (window.requestIdleCallback ?? window.setTimeout)(() => setReady(true));
    if (document.readyState === "complete") load();
    else window.addEventListener("load", load, { once: true });
    return () => window.removeEventListener("load", load);
  }, []);
  return ready && <Sky />;
}
