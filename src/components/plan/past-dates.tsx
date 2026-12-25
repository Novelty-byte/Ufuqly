"use client";

import { ChevronDown } from "lucide-react";
import { formatDate } from "@/core/chat/format";
import { movedRange, type HowSure, type PastDates } from "@/core/past-dates";
import type { StudentGroup } from "@/core/types";
import { useMessages } from "@/messages/client/context";

/** "How sure is this date?" on the Result Clock's card: a closed line that opens to the board's real dates of past years. */
export function PastDatesPanel({ sure, hidden }: { sure: HowSure; hidden: boolean }) {
  const messages = useMessages();
  const t = messages.plan.clock.past;
  const { board, from, lists } = sure;
  const names = (groups: readonly StudentGroup[]) => messages.chat.list(groups.map((g) => messages.chat.groups[g]));

  const list = (past: PastDates, i: number) => {
    const { exam, shown, official, dates } = past;
    const range = movedRange(past);
    const others = dates.find((d) => d.otherGroups)?.otherGroups;
    return (
      <div key={exam} data-exam={exam} className="mt-4 first:mt-1">
        {official && <p className="mb-3 text-foreground">{official === shown ? t.official : t.nowOfficial(formatDate(official))}</p>}
        {dates.length > 0 && (
          <>
            <h3 className="font-sans font-medium text-foreground">{t.title(board ?? "", exam === "hssc_part1" || exam === "hssc_part2" ? exam : "a_level")}</h3>
            <ol className="mt-1.5 max-w-lg divide-y">
              {dates.map((d) => (
                <li key={d.date} className="flex flex-wrap items-baseline justify-between gap-x-2 py-2">
                  <span className="font-mono text-foreground">{formatDate(d.date)}</span>
                  {d.moved && <span>{t.moved(d.moved.days, d.moved.than)}</span>}
                  {d.ahead && <span className="basis-full text-horizon">{t.ahead}</span>}
                  {d.otherGroups && <span className="basis-full">{names(d.otherGroups)}</span>}
                </li>
              ))}
            </ol>
          </>
        )}
        <p className="mt-2 max-w-prose">
          {range
            ? `${t.range(range.least, range.most)}${official || from === "student" || i > 0 ? "" : ` ${t.guide}`}`
            : dates.length === 0
              ? t.none(board ?? "")
              : dates.length === 1
                ? t.one
                : t.apart}
        </p>
        {others && <p className="mt-2 max-w-prose">{t.otherGroups(names(others), dates.every((d) => d.otherGroups))}</p>}
      </div>
    );
  };

  return (
    <details hidden={hidden} className="group/past text-small text-muted-foreground">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-body font-medium text-foreground sm:w-fit [&::-webkit-details-marker]:hidden">
        {t.label}
        <ChevronDown aria-hidden className="size-5 shrink-0 text-horizon transition-transform duration-(--motion-fast) group-open/past:rotate-180" />
      </summary>
      {from === "student" && <p className="mt-1 max-w-prose text-foreground">{t.student}</p>}
      {board === null ? <p className="mt-2 max-w-prose">{t.unlisted}</p> : lists.map(list)}
    </details>
  );
}
