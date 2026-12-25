import { cn } from "cn";
import { Link } from "@/components/flight/link";
import { formatDate, formatMonth, formatShortMonth } from "@/core/chat/format";
import { closesSoon, daysBetween } from "@/core/dates";
import { byMonth, type SavedPage, type TimetableDate } from "@/core/saved";
import type { IsoDate } from "@/core/types";
import { useMessages } from "@/messages/client/context";
import { pageOf } from "./saved-row";

/** Every date of the saved items, by month. The next one has the tile of a calendar's day. */
export function Timetable({ page: { timetable, degree }, today }: { page: SavedPage; today: IsoDate }) {
  const t = useMessages().saved;
  return (
    <section aria-labelledby="timetable">
      <h2 id="timetable" className="text-h3">
        {t.timetable}
      </h2>
      {timetable.every((d) => d.what === "result") && <p className="mt-4 rounded-card border border-dashed px-4 py-5 text-small text-muted-foreground">{t.noDates}</p>}
      {byMonth(timetable).map(({ month, dates }) => (
        <section key={month} aria-labelledby={`month-${month}`} className="mt-6">
          <h3 id={`month-${month}`} className="border-b-2 border-horizon pb-2 text-lead">
            {formatMonth(month)}
          </h3>
          <ol className="divide-y">
            {dates.map((d) => (
              <li key={d.what === "result" ? d.what : `${d.what} ${d.item.id}`}>
                <Line d={d} next={d === timetable[0]} degree={degree} today={today} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </section>
  );
}

const lineClass = "flex items-start gap-3.5 py-3.5";

function Line({ d, next, degree, today }: { d: TimetableDate; next: boolean; degree: boolean; today: IsoDate }) {
  const messages = useMessages();
  const t = messages.saved;
  const { plan, calendar } = messages;
  const days = daysBetween(today, d.date);
  const due = d.what === "deadline" || d.what === "upload_by" || d.what === "register";
  const what = d.what === "result" ? (degree ? plan.degree.line : plan.clock.line.result) : d.what === "upload_by" && degree ? t.uploadDegree : t.what[d.what];
  const line = (
    <>
      <span className="sr-only">{formatDate(d.date)}</span>
      {next ? (
        <span aria-hidden className="date-tile">
          <span>{Number(d.date.slice(8))}</span>
          <span>{formatShortMonth(d.date).split(" ")[0]}</span>
        </span>
      ) : (
        <span aria-hidden className="w-13 shrink-0 pt-1.5 text-center font-heading text-[1.375rem] leading-none">
          {Number(d.date.slice(8))}
        </span>
      )}
      <span className="min-w-0 grow">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-small">
          <span className="text-muted-foreground">{what}</span>
          <span className={cn("font-mono", due && closesSoon(today, d.date) ? "font-medium text-warning" : "text-muted-foreground")}>{due ? plan.card.daysLeft(days) : plan.clock.daysAway(days)}</span>
        </span>
        {d.what === "result" ? <span className="block text-small">{calendar.resultNote[d.known]}</span> : <span className="block font-medium text-balance group-hover/line:underline">{d.item.name}</span>}
      </span>
    </>
  );
  return d.what === "result" ? (
    <div className={lineClass}>{line}</div>
  ) : (
    <Link href={pageOf(d.item)} className={cn("group/line", lineClass)}>
      {line}
    </Link>
  );
}
