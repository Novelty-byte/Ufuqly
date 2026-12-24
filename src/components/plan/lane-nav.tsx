"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useMessages } from "@/messages/client/context";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Where the lanes stand under each other they make one long page: this bar stays under the header, shows which
 * lane is on the screen and jumps to the others. It goes when the lanes stand side by side (globals.css).
 */
export function LaneNav({ lanes }: { lanes: { id: string; title: string; count: number }[] }) {
  const messages = useMessages();
  const bar = useRef<HTMLElement>(null);
  const [at, setAt] = useState<string>();
  const ids = lanes.map((lane) => lane.id).join(" ");
  // beside the bar, not in the whole document: Next keeps earlier pages there, hidden
  const find = (id: string) => bar.current?.parentElement?.querySelector(`#${id}`);

  useEffect(() => {
    // the lane that crosses the upper middle of the screen is the one being read
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && setAt(e.target.id)), { rootMargin: "-35% 0px -60%" });
    for (const id of ids.split(" ")) {
      const lane = find(id);
      if (lane) seen.observe(lane);
    }
    return () => seen.disconnect();
  }, [ids]);

  useEffect(() => {
    const link = bar.current?.querySelector<HTMLElement>("[aria-current]");
    if (link) bar.current?.scrollTo({ left: link.offsetLeft - 24, behavior: calm() ? "auto" : "smooth" });
  }, [at]);

  function go(e: MouseEvent, id: string) {
    const lane = find(id);
    if (!lane) return;
    e.preventDefault();
    lane.scrollIntoView({ behavior: calm() ? "auto" : "smooth" });
    lane.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }

  return (
    <nav ref={bar} aria-label={messages.plan.jump} className="lane-nav">
      {lanes.map(({ id, title, count }) => (
        <a key={id} href={`#${id}`} aria-current={at === id ? "location" : undefined} onClick={(e) => go(e, id)}>
          {title}
          <span className="font-mono text-label">{count}</span>
        </a>
      ))}
    </nav>
  );
}
