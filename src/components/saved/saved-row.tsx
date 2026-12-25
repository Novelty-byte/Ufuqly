import { cn } from "cn";
import { Link } from "@/components/flight/link";
import { formatDate } from "@/core/chat/format";
import { dateText } from "@/core/compete";
import { closesSoon, daysBetween } from "@/core/dates";
import type { SavedLine, SavedRecord } from "@/core/saved";
import type { IsoDate } from "@/core/types";
import { useMessages } from "@/messages/client/context";
import { SaveButton } from "./save-button";

/** Our own page about a saved item. */
export const pageOf = ({ kind, id }: Pick<SavedRecord, "kind" | "id">) => `/${kind === "scholarship" ? "s" : "c"}/${id}`;

/** One saved scholarship or competition, with its date and the button that takes it off again. */
export function SavedRow({ item, saved, today, onPress }: { item: SavedLine; /** False once it is removed: the row stays for Undo. */ saved: boolean; today: IsoDate; /** Any press of the button, also by keyboard. */ onPress: () => void }) {
  const t = useMessages().saved;
  const name = item.state === "withdrawn" ? t.withdrawn[item.kind] : item.name;
  return (
    <li className="card-line group/card p-4 text-small">
      <h3 className="font-sans text-body leading-snug font-medium text-balance">
        {item.state === "withdrawn" ? (
          name
        ) : (
          // the link covers the whole row; the button sits above it
          <Link href={pageOf(item)} className="after:absolute after:inset-0 after:content-[''] group-hover/card:underline">
            {name}
          </Link>
        )}
      </h3>
      {item.state === "withdrawn" ? <p className="text-muted-foreground">{t.withdrawnText}</p> : <Dates item={item} today={today} />}
      <div onClick={onPress} className="relative z-1 mt-3 flex w-fit flex-wrap">
        <SaveButton kind={item.kind} id={item.id} name={name} saved={saved} here />
      </div>
    </li>
  );
}

function Dates({ item, today }: { item: SavedRecord; today: IsoDate }) {
  const messages = useMessages();
  const t = messages.saved;
  const card = messages.plan.card;
  const contest = messages.compete.card;
  const { state, deadline } = item;
  return (
    <>
      <p className="text-muted-foreground">{[item.by, item.country].filter(Boolean).join(", ")}</p>
      <div className="mt-2 space-y-0.5">
        {state === "open" && deadline && (
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span>
              {t.what[item.kind === "scholarship" ? "deadline" : "register"]} <span className="font-mono">{formatDate(deadline)}</span>
            </span>
            <span className={cn("font-mono", closesSoon(today, deadline) ? "font-medium text-warning" : "text-muted-foreground")}>{card.daysLeft(daysBetween(today, deadline))}</span>
          </p>
        )}
        {state === "next_cycle" && deadline && (
          <>
            <p>{card.thisDeadline(formatDate(deadline))}</p>
            <p className="text-muted-foreground">{t.nextCycle}</p>
          </>
        )}
        {state === "closed" && deadline && (
          <>
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-label">{t.closed}</span>
              {card.lastDeadline(formatDate(deadline))}
            </p>
            <p className="text-muted-foreground">{card.nextUnknown}</p>
          </>
        )}
        {state === "varies" && <p>{card.varies}</p>}
        {state === "unannounced" && <p>{card.nextUnknown}</p>}
        {item.opens && <p>{contest.opens(formatDate(item.opens))}</p>}
        {item.contestDates && (
          <p>
            {contest.dates}: {dateText(item.contestDates)}
          </p>
        )}
      </div>
    </>
  );
}
