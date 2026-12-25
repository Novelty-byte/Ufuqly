import { OfficialLink } from "@/components/plan/plan-card";
import { formatDate } from "@/core/chat/format";
import { daysBetween } from "@/core/dates";
import { lastRound, SAUDI_ROUND } from "@/core/last-round";
import type { IsoDate } from "@/core/types";
import { getMessages } from "@/messages/server";
import { BoardPair, type BoardRow } from "./board-pair";

const [FROM, TO]: IsoDate[] = ["2026-07-01", "2026-11-15"];
const MONTHS: IsoDate[] = ["2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01", "2026-11-01"];
const at = (date: IsoDate) => (100 * daysBetween(FROM, date)) / daysBetween(FROM, TO);
const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
/** "31 July": everything here is in 2026. */
const day = (date: IsoDate) => formatDate(date).replace(/ \d{4}$/, "");

/** Two boards against five scholarships that have closed: the same marks, and only one of them in time. Real dates of 2026. */
export async function Boards() {
  const messages = await getMessages();
  const t = messages.landing.boards;
  const boards = messages.landing.dates.boards.map(({ name, date }): BoardRow => {
    const { papersFrom, papersTo, verdict } = lastRound(date as IsoDate, SAUDI_ROUND.deadline);
    return { name, verdict, result: day(date as IsoDate), papers: t.range(day(papersFrom), day(papersTo)), at: at(date as IsoDate), from: at(papersFrom), to: at(papersTo) };
  });
  return (
    <section id="boards" aria-labelledby="boards-title" className="boards dark">
      <div className="land-wrap">
        <h2 id="boards-title" className="text-h2">
          {t.title}
        </h2>
        <p className="boards-lead text-lead text-muted-foreground">{t.lead}</p>
        <BoardPair
          boards={boards}
          first={["Karachi", "Punjab"]}
          words={{ pick: t.pick, result: t.result, papers: t.papers, verdicts: t.verdicts, closed: t.closed }}
          closed={at(SAUDI_ROUND.deadline)}
          months={MONTHS.map((date) => ({ name: month.format(new Date(`${date}T00:00:00Z`)), at: at(date) }))}
        />
        <p className="boards-note text-small text-muted-foreground">{t.note}</p>
        <details className="boards-list">
          <summary>{t.list}</summary>
          <ul>
            {SAUDI_ROUND.scholarships.map((s) => (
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
