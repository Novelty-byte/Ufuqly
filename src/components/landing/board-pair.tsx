"use client";

import { useState } from "react";
import type { RoundVerdict } from "@/core/last-round";

/** A board with its dates in words, and their places on the timeline in percent. */
export type BoardRow = { name: string; verdict: RoundVerdict; result: string; papers: string; at: number; from: number; to: number };
type Words = { pick: readonly string[]; result: string; papers: string; verdicts: Record<RoundVerdict, string>; closed: string };

/** Pick two boards: each one's answer in words, and both on one timeline, crossed by the day the scholarships closed. */
export function BoardPair({ boards, first, words, closed, months }: { boards: BoardRow[]; first: [string, string]; words: Words; closed: number; months: { name: string; at: number }[] }) {
  const [names, setNames] = useState(first);
  const pair = names.map((name) => boards.find((b) => b.name === name) as BoardRow);
  return (
    <>
      <div className="boards-pair">
        {pair.map((board, i) => (
          <div key={i} data-verdict={board.verdict} className="boards-one">
            <label htmlFor={`board-${i}`} className="text-small text-muted-foreground">
              {words.pick[i]}
            </label>
            <select id={`board-${i}`} value={board.name} onChange={(e) => setNames(i ? [names[0], e.target.value] : [e.target.value, names[1]])}>
              {boards.map((b) => (
                <option key={b.name} disabled={b.name === names[1 - i]}>
                  {b.name}
                </option>
              ))}
            </select>
            <div role="status">
              <p className="boards-verdict text-h3 font-heading">{words.verdicts[board.verdict]}</p>
              <dl className="text-small">
                <dt className="text-muted-foreground">{words.result}</dt>
                <dd>{board.result}</dd>
                <dt className="text-muted-foreground">{words.papers}</dt>
                <dd>{board.papers}</dd>
              </dl>
            </div>
          </div>
        ))}
      </div>
      {/* the words above say all of this */}
      <div aria-hidden className="boards-chart" style={{ "--closed": `${closed}%` } as React.CSSProperties}>
        <span className="boards-closed">
          <span>{words.closed}</span>
        </span>
        {pair.map((board, i) => (
          <div key={i} data-verdict={board.verdict} className="boards-row" style={{ "--at": `${board.at}%`, "--from": `${board.from}%`, "--wide": `${board.to - board.from}%` } as React.CSSProperties}>
            <span className="boards-name">{board.name}</span>
            <span className="boards-wait" />
            <span className="boards-result" />
            <span className="boards-papers" />
          </div>
        ))}
        <div className="boards-months">
          {months.map((m) => (
            <span key={m.name} style={{ left: `${m.at}%` }}>
              {m.name}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
