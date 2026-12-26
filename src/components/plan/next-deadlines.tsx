import { Link } from "@/components/flight/link";
import { cn } from "cn";
import { formatDate, formatShortMonth } from "@/core/chat/format";
import { byDate, closesSoon, daysBetween } from "@/core/dates";
import type { IsoDate } from "@/core/types";
import { useMessages } from "@/messages/client/context";
import type { PlanItem } from "./plan-card";

/** Enough to act on this week; the lanes below have them all. */
const SHOWN = 3;

/** The soonest deadlines the student can make, whatever lane or country they are in. The example plan's open the official page: ours needs the student's own plan. */
export function NextDeadlines({ items, today, own }: { items: PlanItem[]; today: IsoDate; own: boolean }) {
  const messages = useMessages();
  const next = items
    .flatMap(({ record }) => (record.deadline ? [{ id: record.id, name: record.name, date: record.deadline, link: own ? { href: `/s/${record.id}` } : { href: record.official_url, target: "_blank", rel: "noopener noreferrer" } }] : []))
    .sort((a, b) => byDate(a.date, b.date))
    .slice(0, SHOWN);
  if (next.length === 0) return null;
  return (
    <section aria-labelledby="soon" className="mt-10">
      <h2 id="soon" className="mb-4 text-h3">
        {messages.plan.soon}
      </h2>
      <ol className="grid gap-3 @2xl:grid-cols-3">
        {next.map(({ id, name, date, link }) => (
          <li key={id}>
            <Link {...link} className="card-line flex h-full items-center gap-3.5 rounded-card border bg-card p-3 pr-4 transition-[border-color] duration-(--motion-base) hover:border-link/60">
              <span className="sr-only">{formatDate(date)}</span>
              <span aria-hidden className="date-tile">
                <span>{Number(date.slice(8))}</span>
                <span>{formatShortMonth(date).split(" ")[0]}</span>
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 text-small font-medium">{name}</span>
                <span className={cn("block font-mono text-small", closesSoon(today, date) ? "font-medium text-warning" : "text-muted-foreground")}>{messages.plan.card.daysLeft(daysBetween(today, date))}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
