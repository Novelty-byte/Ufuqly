"use client";
/* eslint-disable @next/next/no-img-element -- small pictures of one size, already packed */

import { useRef, useState, type CSSProperties } from "react";
import cloud from "@/components/flight/cloud.webp";
import { useMessages } from "@/messages/client/context";
import plane from "./plane.webp";
import "./lost.css";

/** Each digit, and how far along the plane is when its halves have closed. */
const DIGITS = [["4", 0.36], ["0", 0.62], ["4", 0.9]] as const;
/** Where the clouds stand in the sky, in parts of its width and height, their size, and how far they drift. */
const CLOUDS = [[0.04, 0.2, 0.8, 3], [0.7, 0.1, 1, 7], [0.4, 0.04, 0.5, 2]];

/**
 * The 404: cut along the horizon like the logo, but its halves have slipped. The visitor pulls the plane along the line;
 * each digit closes as it passes and the night turns to day. The plane is a slider, so a finger and the arrow keys work too.
 * One number, --p, drives all of it in lost.css.
 */
export function Horizon() {
  const t = useMessages().lost;
  const slider = useRef<HTMLInputElement>(null);
  const [at, setAt] = useState(0);
  const [round, setRound] = useState(0);
  const found = at > 0.995;

  function again() {
    setAt(0);
    setRound(round + 1);
    slider.current?.focus();
  }

  return (
    <div className="lost" style={{ "--p": found ? 1 : at } as CSSProperties} data-found={found || undefined} data-again={(round > 0 && at === 0) || undefined}>
      <div aria-hidden className="lost-sky">
        <div className="lost-day" />
        <span className="lost-sun" />
        {CLOUDS.map(([x, y, size, drift]) => (
          <img key={x} src={cloud.src} alt="" className="lost-cloud" style={{ left: `${x * 100}%`, top: `${y * 100}%`, "--size": size, "--drift": drift } as CSSProperties} />
        ))}
      </div>
      <div aria-hidden className="lost-sea">
        <div className="lost-day" />
      </div>
      <div aria-hidden className="lost-code">
        {DIGITS.map(([digit, closed], i) => (
          <span key={i} style={{ "--closed": closed } as CSSProperties}>
            <span>{digit}</span>
            <span>{digit}</span>
          </span>
        ))}
      </div>
      <span aria-hidden className="lost-line" />
      <span aria-hidden className="lost-trail" />
      <input ref={slider} type="range" min={0} max={1} step="any" value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label={t.pull} aria-valuetext={`${Math.round(at * 100)}%`} className="lost-slider" />
      <div aria-hidden key={round} className="lost-plane">
        <img src={plane.src} alt="" width={plane.width} height={plane.height} />
      </div>
      <div className="lost-words">
        <p aria-live="polite">{found ? t.found : t.pull}</p>
        {found && (
          <button type="button" onClick={again}>
            {t.again}
          </button>
        )}
      </div>
    </div>
  );
}
