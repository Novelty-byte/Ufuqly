import { Fragment } from "react";
import { OfficialLink } from "@/components/plan/plan-card";
import { formatDate } from "@/core/chat/format";
import { daysBetween } from "@/core/dates";
import { lastRound, SAUDI_ROUND } from "@/core/last-round";
import type { IsoDate } from "@/core/types";
import { getMessages } from "@/messages/server";
import { BoardRace } from "./board-race";
import type { BoardRow } from "./board-story";

const { deadline, scholarships } = SAUDI_ROUND;
const left = (date: IsoDate) => daysBetween(date, deadline);
/** "31 July", kept on one line: everything here is in 2026. */
const day = (date: IsoDate) => formatDate(date).replace(/ \d{4}$/, "").replace(" ", "\u00a0");

/** Two students with the same marks and one deadline: whose board was early enough? Real dates of 2026. */
export async function Boards() {
  const messages = await getMessages();
  const t = messages.landing.boards;
  const boards = messages.landing.dates.boards.map(({ name, date }): BoardRow => {
    const { papersFrom, papersTo, verdict } = lastRound(date as IsoDate, deadline);
    const papers: (from: string, to: string) => string = t.papers[verdict];
    return { name, verdict, result: left(date as IsoDate), from: left(papersFrom), to: left(papersTo), facts: [t.result(day(date as IsoDate)), papers(day(papersFrom), day(papersTo))] };
  });
  const { pick, prize, days, closed, marks, pause, play, again, waiting, out, wait, verdicts } = t;
  return (
    <section id="boards" aria-labelledby="boards-title" className="boards dark">
      <div className="land-wrap boards-grid">
        <div className="boards-text">
          <h2 id="boards-title" className="text-h2">
            {t.title.map((line) => (
              <Fragment key={line}>
                <span>{line}</span>{" "}
              </Fragment>
            ))}
          </h2>
          <p className="text-lead">{t.lead}</p>
        </div>
        <BoardRace
          boards={boards}
          pairs={[
            ["Karachi", "Punjab"],
            ["Federal", "Quetta"],
            ["Peshawar", "Hyderabad"],
          ]}
          deadline={deadline}
          words={{ pick, prize, days, closed, marks, pause, play, again, waiting, out, wait, verdicts }}
        />
        <details className="boards-more text-small">
          <summary>{t.about}</summary>
          <p>{t.note}</p>
          <ul>
            {scholarships.map((s) => (
              <li key={s.name}>
                <OfficialLink href={s.url} note={s.women ? t.women : undefined}>
                  {s.name}
                </OfficialLink>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
