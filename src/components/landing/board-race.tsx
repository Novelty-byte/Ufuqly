"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import cap from "@/components/site/scene/cap.webp";
import { formatDate } from "@/core/chat/format";
import { addDays } from "@/core/dates";
import type { RoundVerdict } from "@/core/last-round";
import type { IsoDate } from "@/core/types";

/** A board. Its days are counted back from the deadline: 13 is 13 days before it, -8 is 8 days after. */
export type BoardRow = { name: string; verdict: RoundVerdict; result: number; from: number; to: number; facts: string[] };
type Words = { pick: readonly string[]; prize: string; days: string; closed: string; marks: string; again: string; waiting: string; out: string; wait: string; verdicts: Record<RoundVerdict, string> };

/** Where a student stands with this many days left. */
function stageOf(board: BoardRow, left: number): "waiting" | "out" | RoundVerdict {
  if (left > board.result) return "waiting";
  if (board.verdict === "ready" && left <= board.to) return "ready";
  if (board.verdict === "tight" && left <= board.from) return "tight";
  return left > 0 ? "out" : board.verdict;
}

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const startOf = (pair: BoardRow[]) => Math.max(...pair.map((b) => b.result)) + 4;

/**
 * The days tick by to the deadline. A student's marksheet turns over when the board's result is out, and goes through
 * the gate when the papers are ready; then the gate shuts. The page arrives with the end of the story, so it's whole
 * without JavaScript and with reduced motion; it's wound back while it's still off the screen, and plays when it's seen.
 */
export function BoardRace({ boards, first, deadline, words }: { boards: BoardRow[]; first: [string, string]; deadline: IsoDate; words: Words }) {
  const [names, setNames] = useState(first);
  const [left, setLeft] = useState(0);
  const scene = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const pairOf = (two: string[]) => two.map((name) => boards.find((b) => b.name === name) as BoardRow);
  const pair = pairOf(names);
  const start = startOf(pair);

  function play(two: BoardRow[]) {
    window.clearTimeout(timer.current);
    if (still()) return setLeft(0);
    const from = startOf(two);
    // the days on which something happens stay a second, the others fly past
    const stops = two.flatMap((b) => [b.result, b.verdict === "ready" ? b.to : b.from]);
    const show = (day: number) => {
      setLeft(day);
      if (day > 0) timer.current = window.setTimeout(show, day === from ? 900 : stops.includes(day) ? 1000 : 45, day - 1);
    };
    show(from);
  }

  const begin = useRef(play);
  useEffect(() => {
    begin.current = play;
  });
  useEffect(() => {
    const two = first.map((name) => boards.find((b) => b.name === name) as BoardRow);
    let off = false;
    const seen = new IntersectionObserver(
      ([scene]) => {
        if (!off && scene.isIntersecting) return seen.disconnect(); // already being read: it stays as it is
        if (!off) setLeft(startOf(two));
        off = true;
        if (scene.intersectionRatio < 0.75) return;
        seen.disconnect();
        begin.current(two);
      },
      { threshold: [0, 0.75] },
    );
    if (scene.current && !still()) seen.observe(scene.current);
    return () => {
      seen.disconnect();
      window.clearTimeout(timer.current);
    };
    // only once: a new pair starts from its own picker
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="boards-race">
      <p role="status" className="sr-only">
        {pair.map((b) => `${b.name}: ${words.verdicts[b.verdict]}. ${b.facts.join(". ")}.`).join(" ")}
      </p>
      <div className="boards-clock">
        <p aria-hidden>
          <span className="boards-date font-heading">{formatDate(addDays(deadline, -left)).replace(/ \d{4}$/, "")}</span>
          <span className="text-small text-muted-foreground">{left > 0 ? `${words.days}: ${left}` : words.closed}</span>
        </p>
        <button type="button" onClick={() => play(pair)} className="boards-again text-small">
          <RotateCcw aria-hidden className="size-4" />
          {words.again}
        </button>
        <span aria-hidden className="boards-time" style={{ transform: `scaleX(${1 - left / start})` }} />
      </div>
      <div ref={scene} className="boards-scene">
        {pair.map((board, i) => {
          const stage = stageOf(board, left);
          const facts = board.facts.map((fact) => <span key={fact}>{fact}</span>);
          return (
            <div key={i} data-stage={stage} className="boards-lane">
              <span aria-hidden className="boards-night" />
              <span aria-hidden className="boards-gate" />
              <p aria-hidden key={stage} className="boards-say">
                {stage === "waiting" && <b>{words.waiting}</b>}
                {stage === "out" && (
                  <>
                    <b>{words.out}</b>
                    <span>{words.wait}</span>
                  </>
                )}
                {stage === board.verdict && (
                  <>
                    <b className="boards-verdict font-heading">{words.verdicts[stage]}</b>
                    {facts}
                  </>
                )}
              </p>
              <span aria-hidden className="boards-sheet">
                <span className="boards-turn">
                  <span className="boards-blank">
                    <strong>{board.name}</strong>
                    <small>{words.marks}</small>
                    <b className="font-heading">?</b>
                  </span>
                  <span className="boards-marks">
                    <strong>{board.name}</strong>
                    <small>{words.marks}</small>
                    <b className="font-heading">85%</b>
                    <i />
                    <em>IBCC</em>
                  </span>
                </span>
              </span>
              <select
                aria-label={words.pick[i]}
                value={board.name}
                onChange={(e) => {
                  const next: [string, string] = i ? [names[0], e.target.value] : [e.target.value, names[1]];
                  setNames(next);
                  play(pairOf(next));
                }}
              >
                {boards.map((b) => (
                  <option key={b.name} disabled={b.name === names[1 - i]}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
        <p aria-hidden className="boards-prize text-small">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cap.src} width={cap.width} height={cap.height} alt="" loading="lazy" />
          {words.prize}
        </p>
      </div>
    </div>
  );
}
