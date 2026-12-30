"use client";

import gsap from "gsap";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { formatDate } from "@/core/chat/format";
import { addDays } from "@/core/dates";
import type { RoundVerdict } from "@/core/last-round";
import type { IsoDate } from "@/core/types";
import { type BoardRow, LEAN, NIGHT, nightfall, REST, tell } from "./board-story";

type Names = readonly [string, string];
type Words = { pick: readonly string[]; prize: string; days: string; closed: string; marks: string; pause: string; play: string; again: string; waiting: string; out: string; wait: string; verdicts: Record<RoundVerdict, string> };

/**
 * Two marksheets on their way through the horizon before the deadline (board-story.ts). The pairs follow each other by
 * themselves, for as long as the scene is looked at. The page arrives with the first pair's result, so it's whole
 * without JavaScript; with reduced motion it stays like that, and a pick only changes the result.
 */
export function BoardRace({ boards, pairs, deadline, words }: { boards: BoardRow[]; pairs: Names[]; deadline: IsoDate; words: Words }) {
  const [names, setNames] = useState(pairs[0]); // on the marksheets
  const [chosen, setChosen] = useState(pairs[0]); // in the pickers: a pick shows at once, the marksheets change in the dark
  const [turning, setTurning] = useState(false); // from one pair to the next
  const [mine, setMine] = useState(false); // the visitor's own pick
  // runs by itself, plays a picked pair once, or rests. None of them: there is no story
  const [mode, setMode] = useState<"auto" | "once" | "still">();
  const [seen, setSeen] = useState(false);
  const race = useRef<HTMLDivElement>(null);
  const date = useRef<HTMLParagraphElement>(null);
  const story = useRef<gsap.core.Timeline>(null);
  const clock = useRef({ left: 0 });
  const turn = useRef(0);

  const pairOf = (two: Names) => two.map((name) => boards.find((b) => b.name === name) as BoardRow);
  const lines = (left: number) => [...formatDate(addDays(deadline, -left)).split(" ").slice(0, 2), left > 0 ? `${words.days}: ${left}` : words.closed];
  /** The day on show, straight into the page: it changes up to 60 times a second. */
  const write = () => {
    const now = lines(Math.round(clock.current.left));
    date.current?.querySelectorAll("span").forEach((el, i) => {
      if (el.textContent !== now[i]) el.textContent = now[i];
    });
  };
  const begin = (two: Names) => tell(race.current as HTMLElement, pairOf(two), clock.current, write).eventCallback("onComplete", () => ended.current());

  function go(next: Names) {
    story.current?.kill();
    story.current = nightfall(race.current as HTMLElement).eventCallback("onComplete", () => {
      flushSync(() => {
        setNames(next);
        setChosen(next);
        setTurning(false);
      });
      story.current = begin(next);
    });
  }
  /** The next pair that isn't the one on show. */
  function moveOn() {
    do turn.current = (turn.current + 1) % pairs.length;
    while (pairs[turn.current].every((name) => chosen.includes(name)));
    setMine(false);
    setTurning(true);
    go(pairs[turn.current]);
  }
  function pick(next: Names) {
    setMine(true);
    setTurning(false);
    setChosen(next);
    if (!mode) return setNames(next);
    setMode("once");
    go(next);
  }
  function toggle() {
    setMode(mode === "still" ? "auto" : "still");
    if (mode === "still" && story.current?.progress() === 1) moveOn();
  }

  const ended = useRef(() => {});
  useEffect(() => {
    ended.current = () => (mode === "auto" ? moveOn() : setMode("still"));
  });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let near = false;
    const look = () => setSeen(near && !document.hidden);
    const watch = new IntersectionObserver(
      (messages) => {
        const scene = messages.at(-1)!; // a busy browser hands over several at once: the last one is how it is now
        if (!story.current) {
          // wound back while it's off the screen; if it's being read already, it goes on from the result
          story.current = begin(pairs[0]).pause(scene.isIntersecting ? "end" : "day");
          write();
          setMode("auto");
        }
        near = scene.intersectionRatio >= 0.5 || (near && scene.isIntersecting);
        look();
      },
      { threshold: [0, 0.5] },
    );
    watch.observe(race.current as HTMLElement);
    document.addEventListener("visibilitychange", look);
    return () => {
      watch.disconnect();
      document.removeEventListener("visibilitychange", look);
      story.current?.kill();
      story.current = null;
      // Next keeps the page a visitor left, and on the way back the story starts again from the first pair
      turn.current = 0;
      setNames(pairs[0]);
      setChosen(pairs[0]);
      setTurning(false);
      setMine(false);
      setSeen(false);
    };
    // only once: from here on the story goes from pair to pair by itself
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    gsap.ticker.tick(); // GSAP's lag smoothing is off on this page (Lenis): without this, the time away would be jumped over
    story.current?.paused(!seen || mode === "still");
  }, [seen, mode]);

  const said = pairOf(chosen)
    .map((b) => `${b.name}: ${words.verdicts[b.verdict]}. ${b.facts.join(". ")}.`)
    .join(" ");
  const [day, month, left] = lines(0);
  const PlayOrPause = mode === "still" ? Play : Pause;
  return (
    <div ref={race} data-mode={mode} data-turning={turning || undefined} className="boards-race">
      {/* only the visitor's own pick is read out, not every change of the story */}
      <p role="status" className="sr-only">
        {mine && said}
      </p>
      {!mine && <p className="sr-only">{said}</p>}
      <div className="boards-clock">
        <p aria-hidden ref={date} className="boards-date font-heading">
          <span>{day}</span>
          <span>{month}</span>
          <span className="boards-left">{left}</span>
        </p>
        <div className="boards-controls">
          <button type="button" aria-label={mode === "still" ? words.play : words.pause} onClick={toggle}>
            <PlayOrPause aria-hidden strokeWidth={0} className="size-4 fill-current" />
          </button>
          <button
            type="button"
            aria-label={words.again}
            onClick={() => {
              if (mode !== "auto") setMode("once");
              go(chosen);
            }}
          >
            <RotateCcw aria-hidden className="size-4" />
          </button>
        </div>
      </div>
      <div className="boards-scene">
        <span aria-hidden className="boards-day" />
        {pairOf(names).map(({ verdict }, i) => (
          <span key={i} aria-hidden className="boards-veil" style={{ "--night-at": `${(i ? 1 : -1) * NIGHT[verdict]}%` } as React.CSSProperties} />
        ))}
        <span aria-hidden className="boards-sea" />
        {pairOf(names).map(({ name, verdict, facts }, i) => (
          <div key={i} data-verdict={verdict} className="boards-lane">
            <span aria-hidden className="boards-shade" />
            <span aria-hidden className="boards-sheet" style={{ "--rest": `${REST[verdict]}%`, "--lean": `${LEAN[i]}deg` } as React.CSSProperties}>
              <span className="boards-sway">
                {["?", "85%"].map((mark, side) => (
                  <span key={mark} className={side ? "boards-front" : "boards-back"}>
                    <span className="boards-print">
                      <strong>{name}</strong>
                      <small>{words.marks}</small>
                      <b className="font-heading">{mark}</b>
                    </span>
                    {side === 1 && <i className="boards-stamp" />}
                  </span>
                ))}
              </span>
            </span>
            <p aria-hidden data-say="waiting" className="boards-say">
              <b>{words.waiting}</b>
            </p>
            <p aria-hidden data-say="out" className="boards-say">
              <b>{words.out}</b>
              <span>{words.wait}</span>
            </p>
            <p aria-hidden data-say="end" className="boards-say">
              <b className="boards-verdict font-heading">{words.verdicts[verdict]}</b>
              {facts.map((fact) => (
                <span key={fact}>{fact}</span>
              ))}
            </p>
            <select
              aria-label={words.pick[i]}
              value={chosen[i]}
              onFocus={() => mode && setMode("still")}
              onChange={(e) => pick(i ? [chosen[0], e.target.value] : [e.target.value, chosen[1]])}
              className="boards-pick"
            >
              {boards.map((b) => (
                <option key={b.name} disabled={b.name === chosen[1 - i]}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        ))}
        <span aria-hidden className="boards-water" />
        <span aria-hidden className="boards-prize">
          {words.prize}
        </span>
      </div>
    </div>
  );
}
