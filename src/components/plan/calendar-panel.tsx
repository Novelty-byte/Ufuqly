"use client";

import { CalendarPlus, Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { formatDate } from "@/core/chat/format";
import { buildIcs, calendarEvents, pickCalendar, type CalendarInput } from "@/core/ics";
import type { PlanCompetition } from "@/core/plan";
import type { IsoDate } from "@/core/types";
import { useMessages } from "@/messages/client/context";

type Row = { key: string; name: string; dates: IsoDate[] };

/** "Add to calendar" on the plan page: the student ticks what goes in, and the file holds only that. */
export function CalendarPanel({ plan, more, className }: { /** Ticked to start with. */ plan: Omit<CalendarInput, "now">; /** Other competitions that fit the student, not ticked to start with. */ more: PlanCompetition[]; /** The plan's action buttons. */ className: string }) {
  const messages = useMessages();
  const t = messages.calendarPanel;
  const [open, setOpen] = useState(false);
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const [downloaded, setDownloaded] = useState(false);

  const extra = new Set(more.map((c) => c.id));
  const all = { ...plan, competitions: [...plan.competitions, ...more] };
  const picked = (key: string) => changed[key] ?? !extra.has(key);
  const chosen = pickCalendar(all, picked);
  const count = calendarEvents(chosen).length;

  const names = new Map([...all.scholarships, ...all.competitions].map((r) => [r.id, r.name]));
  const rows = { result: new Map<string, Row>(), scholarship: new Map<string, Row>(), competition: new Map<string, Row>(), more: new Map<string, Row>() };
  for (const { item, uid, title, date } of calendarEvents(all)) {
    const key = item?.id ?? uid;
    const group = rows[!item ? "result" : extra.has(key) ? "more" : item.kind];
    group.set(key, { key, name: names.get(key) ?? title, dates: [...(group.get(key)?.dates ?? []), date] });
  }

  function download() {
    const url = URL.createObjectURL(new Blob([buildIcs({ ...chosen, now: new Date() })], { type: "text/calendar;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: messages.plan.share.file }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2500);
  }

  const list = (group: Map<string, Row>) => (
    <ul className="divide-y">
      {[...group.values()].map(({ key, name, dates }) => (
        <li key={key}>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5">
            <input type="checkbox" checked={picked(key)} onChange={(e) => setChanged({ ...changed, [key]: e.target.checked })} className="mt-0.5 size-5 shrink-0 accent-primary" />
            <span className="min-w-0">
              {name}
              <span className="block font-mono text-small text-muted-foreground">{dates.map(formatDate).join(", ")}</span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );

  const section = (title: string, group: Map<string, Row>) => {
    if (group.size === 0) return null;
    const keys = [...group.keys()];
    const every = keys.every(picked);
    return (
      <fieldset className="mt-4">
        <legend className="sr-only">{title}</legend>
        <div className="flex items-center justify-between gap-3 border-b">
          <span aria-hidden className="font-medium">
            {title}
          </span>
          <button
            type="button"
            aria-label={`${every ? t.none : t.all}: ${title}`}
            onClick={() => setChanged({ ...changed, ...Object.fromEntries(keys.map((key) => [key, !every])) })}
            className="min-h-11 cursor-pointer text-small font-medium text-link underline decoration-link/40 hover:decoration-link"
          >
            {every ? t.none : t.all}
          </button>
        </div>
        {list(group)}
      </fieldset>
    );
  };

  return (
    <>
      <button type="button" aria-expanded={open} aria-controls="calendar-panel" onClick={() => setOpen(!open)} className={cn(className, "bg-secondary hover:bg-foreground/12")}>
        <CalendarPlus aria-hidden className="size-5" />
        {messages.plan.share.calendar}
      </button>
      <div id="calendar-panel" hidden={!open} className="rounded-card border bg-card p-4 sm:order-last sm:basis-full sm:p-5">
        <p className="max-w-prose text-small text-muted-foreground">{t.text}</p>
        {rows.result.size > 0 && <div className="mt-2">{list(rows.result)}</div>}
        <div className="grid gap-x-8 @2xl:grid-cols-2">
          <div className="min-w-0">{section(t.scholarships, rows.scholarship)}</div>
          <div className="min-w-0">
            {section(t.competitions, rows.competition)}
            {rows.more.size > 0 && (
              <details className="group/more border-t">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium text-link [&::-webkit-details-marker]:hidden">
                  <ChevronDown aria-hidden className="size-5 transition-transform duration-(--motion-fast) group-open/more:rotate-180" />
                  {t.more(rows.more.size)}
                </summary>
                {list(rows.more)}
              </details>
            )}
          </div>
        </div>
        {/* stays in reach while the list scrolls by; on a phone it stands above the chat's button */}
        <div className="sticky bottom-22 mt-4 w-full sm:bottom-4 sm:w-fit">
          <button type="button" disabled={count === 0} onClick={download} className={cn(className, "w-full bg-primary text-primary-foreground shadow-[0_10px_24px_-10px_rgb(14_21_48/55%)] disabled:cursor-default disabled:bg-secondary disabled:text-muted-foreground disabled:shadow-none")}>
            <span aria-hidden className="relative size-5">
              <CalendarPlus className={cn("swap-icon size-5", downloaded && "swap-out")} />
              <Check className={cn("swap-icon size-5", !downloaded && "swap-out")} />
            </span>
            {t.add(count)}
          </button>
        </div>
      </div>
    </>
  );
}
