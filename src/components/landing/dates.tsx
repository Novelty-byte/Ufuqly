import { cn } from "cn";
import { daysBetween } from "@/core/dates";
import type { IsoDate } from "@/core/types";
import { getMessages } from "@/messages/server";

const FROM: IsoDate = "2026-07-01";
const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }); // en-GB writes "Sept"
const short = (date: string) => `${Number(date.slice(8))} ${month.format(new Date(`${date}T00:00:00Z`))}`;

/** One column per board: the later its result, the higher it stands. All of them start on 1 July. */
export async function Dates() {
  const messages = await getMessages();
  const t = messages.landing.dates;
  const LAST = Math.max(...t.boards.map((b) => daysBetween(FROM, b.date as IsoDate)));
  return (
    <section id="dates" aria-labelledby="dates-title" className="dates dark">
      <div className="land-wrap">
        <div className="dates-text">
          <h2 id="dates-title" className="text-h2">
            {t.title}
          </h2>
          <p className="text-lead text-muted-foreground">{t.lead}</p>
        </div>
        <ul aria-label={t.chart} className="columns">
          {t.boards.map((board) => (
            <li key={board.name} className={cn("column", "key" in board && "column-key")} style={{ "--rise": daysBetween(FROM, board.date as IsoDate) / LAST } as React.CSSProperties}>
              <span className="column-name">{board.name}</span>
              <span className="column-bar">
                <time dateTime={board.date} className="column-date">
                  {short(board.date)}
                </time>
              </span>
            </li>
          ))}
          <li aria-hidden className="columns-from">
            {t.from}
          </li>
        </ul>
      </div>
    </section>
  );
}
