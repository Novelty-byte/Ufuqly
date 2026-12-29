"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef } from "react";
import { cn } from "cn";
import { clockLines } from "@/core/chat/reply";
import { formatDate, formatShortMonth } from "@/core/chat/format";
import { addDays, daysBetween, monthOf, yearOf } from "@/core/dates";
import { WHAT_IF_DAYS } from "@/core/lanes";
import type { HowSure } from "@/core/past-dates";
import { stillAhead, type ResultClock } from "@/core/result-clock";
import type { Confidence, IsoDate } from "@/core/types";
import { useMessages } from "@/messages/client/context";
import type { Messages } from "@/messages/en";
import { PastDatesPanel } from "./past-dates";

gsap.registerPlugin(useGSAP);

const STEPS: Record<Confidence, number> = { low: 1, medium: 2, high: 3 };

function heading(clock: ResultClock, messages: Messages): string {
  const t = messages.plan.clock;
  const degreeWords = messages.plan.degree;
  if (clock.kind === "student_estimate") return clock.hecReminder ? degreeWords.student : t.student;
  return clock.target?.method === "announced" ? t.announced : t.expected;
}

/** Where the date comes from, in the words of the confidence table. */
function basis(clock: ResultClock, messages: Messages): string {
  const t = messages.plan.clock;
  const target = clock.target;
  if (!target) return t.basis.student;
  const { examEnd, gapDays, gapYear, movedFromYear } = target.basis;
  if (examEnd && gapDays !== undefined && gapYear) return t.basis.examEnd(formatDate(examEnd), gapDays, gapYear);
  return movedFromYear ? t.basis.moved(movedFromYear) : t.basis.announced;
}

/** The lines after the date itself: the Part I milestone, the paperwork range and the reminders. */
function notes(clock: ResultClock, messages: Messages): string[] {
  const chat = messages.chat.clock;
  const said = new Set<string>([chat.inHand, ...Object.values(chat.confidence)]);
  const [, ...rest] = clockLines(clock, messages);
  return rest.filter((line) => !said.has(line));
}

/** With this many moves, the what-if names the scholarships; with more, it counts them. */
const NAMED = 4;

/** The date counts up from today to the result, and on to the later date in the what-if. */
function CountingDate({ date, today }: { date: IsoDate; today: IsoDate }) {
  const text = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  useGSAP(
    () => {
      const el = text.current;
      const to = daysBetween(today, date);
      if (!el || to <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const at = { days: shown.current };
      gsap.to(at, {
        days: to,
        duration: shown.current ? 0.5 : 1.2,
        ease: "power3.out",
        onUpdate: () => {
          shown.current = at.days;
          el.textContent = formatDate(addDays(today, Math.round(at.days)));
        },
      });
    },
    { dependencies: [date, today] },
  );
  return (
    <>
      <span className="sr-only">{formatDate(date)}</span>
      <span ref={text} aria-hidden className="tabular-nums">
        {formatDate(date)}
      </span>
    </>
  );
}

/**
 * The months from today to the last date that matters, drawn on the horizon: every deadline the student
 * can make, the result rising on its day, and the weeks the IBCC papers take. The lanes below list the
 * same dates in words, so the drawing itself is hidden from screen readers.
 */
function HorizonLine({ today, result, label, papers, deadlines }: { today: IsoDate; label: string; result: IsoDate | null; papers: { from: IsoDate; to: IsoDate } | null; deadlines: readonly IsoDate[] }) {
  const messages = useMessages();
  const t = messages.plan.clock;
  const last = [result, papers?.to, ...deadlines].filter((d): d is IsoDate => !!d).sort().at(-1) ?? addDays(today, 180);
  const span = Math.max(daysBetween(today, last) * 1.04, 60);
  const at = (date: IsoDate) => (daysBetween(today, date) / span) * 100;
  const marks = [...new Set(deadlines)].map((date) => ({ date, n: deadlines.filter((d) => d === date).length }));
  const quarters: IsoDate[] = [];
  const months = Math.ceil(span / 30);
  const every = months > 14 ? 6 : 3;
  for (let i = 1; i <= months; i++) {
    const index = yearOf(today) * 12 + monthOf(today) - 1 + i;
    if (index % every === 0) quarters.push(`${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-01`);
  }

  return (
    <div aria-hidden className="clock-line">
      {papers && (
        <span className="clock-papers" style={{ left: `${at(papers.from)}%`, width: `${at(papers.to) - at(papers.from)}%` }}>
          <span>{t.line.papers}</span>
        </span>
      )}
      {marks.map(({ date, n }) => (
        <span key={date} className={cn("clock-mark", at(date) > 70 && "clock-mark-end")} style={{ left: `${at(date)}%` }}>
          <span className="clock-tip">{t.line.mark(formatDate(date), n)}</span>
        </span>
      ))}
      {result && at(result) >= 0 && (
        <span className="clock-sun" style={{ left: `${at(result)}%` }}>
          <span>{label}</span>
        </span>
      )}
      <span className="clock-tick" style={{ left: 0 }}>
        {t.line.today}
      </span>
      {quarters
        .filter((q) => at(q) > 16 && at(q) < 94)
        .map((q) => (
          <span key={q} className="clock-tick -translate-x-1/2" style={{ left: `${at(q)}%` }}>
            {every === 6 ? formatShortMonth(q) : formatShortMonth(q).split(" ")[0]}
          </span>
        ))}
    </div>
  );
}

type Change = { id: string; name: string; from: string; to: string };
function changesShown(changes: Change[], messages: Messages): Change[] {
  if (changes.length <= NAMED) return changes;
  const move = (c: Change) => `${c.from} ${c.to}`;
  return [...new Map(changes.map((c) => [move(c), c]))].map(([id, one]) => ({ ...one, id, name: messages.plan.filter.count(changes.filter((c) => move(c) === id).length) }));
}

export type WhatIf = { on: boolean; toggle(): void; changes: Change[] };

/** The same clock with every date 2 weeks later, for the what-if. */
function lateClock(clock: ResultClock): ResultClock {
  const late = (date: IsoDate | null) => date && addDays(date, WHAT_IF_DAYS);
  const { milestone } = clock;
  return {
    ...clock,
    resultDate: late(clock.resultDate),
    papersReadyFrom: late(clock.papersReadyFrom),
    papersReadyTo: late(clock.papersReadyTo),
    milestone: milestone && { ...milestone, resultDate: addDays(milestone.resultDate, WHAT_IF_DAYS) },
  };
}

export function ResultClockCard({ clock: saved, sure, today, deadlines, whatIf }: { clock: ResultClock; /** "How sure is this date?", from the board's dates as they are now. */ sure: HowSure | null; today: IsoDate; deadlines: readonly IsoDate[]; whatIf: WhatIf }) {
  const messages = useMessages();
  const t = messages.plan.clock;
  const degreeWords = messages.plan.degree;
  const clock = whatIf.on ? lateClock(saved) : saved;
  const { resultDate: date, papersReadyFrom, papersReadyTo } = clock;
  const papers = papersReadyFrom && papersReadyTo ? { from: papersReadyFrom, to: papersReadyTo } : null;
  const degree = saved.hecReminder; // the Master's path
  const before = date ? deadlines.filter((d) => d <= date).length : deadlines.length;

  return (
    <section aria-labelledby="result-clock" className="clock-card dark rounded-panel px-5 pt-6 pb-5 text-foreground sm:px-8 sm:pt-8 sm:pb-7">
      <div className="grid gap-x-12 gap-y-6 @min-[60rem]:grid-cols-[auto_minmax(0,1fr)]">
        <div>
          <h2 id="result-clock" className="font-sans text-body text-muted-foreground">
            {date ? heading(saved, messages) : degree ? degreeWords.inHand : t.inHand}
            {whatIf.on && <span className="ml-2 inline-block rounded-full bg-primary px-2.5 py-0.5 text-label text-primary-foreground">{t.whatIf.badge}</span>}
          </h2>
          {date ? (
            <>
              <p className="mt-1 font-heading text-[clamp(1.75rem,9vw,4.5rem)] leading-tight tracking-[-0.04em] whitespace-nowrap">
                <CountingDate date={date} today={today} />
              </p>
              <p className="mt-2 font-mono text-small text-horizon">{t.daysAway(Math.max(0, daysBetween(today, date)))}</p>
            </>
          ) : (
            <p className="mt-2 text-lead">{t.inHandText}</p>
          )}
        </div>
        <div className="space-y-2 text-small text-muted-foreground @min-[60rem]:pt-1">
          {clock.confidence && !whatIf.on && (
            <p className="flex items-center gap-2.5 text-body font-medium text-foreground">
              <span aria-hidden className="flex items-end gap-1">
                {[1, 2, 3].map((step) => (
                  <i key={step} className={cn("w-1.5 rounded-full", step <= STEPS[clock.confidence as Confidence] ? "bg-horizon" : "bg-foreground/20")} style={{ height: `${0.375 + step * 0.1875}rem` }} />
                ))}
              </span>
              {t.confidence[clock.confidence]}
            </p>
          )}
          {date && <p>{whatIf.on ? t.whatIf.basis : basis(clock, messages)}</p>}
          {notes(clock, messages).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </div>

      <HorizonLine today={today} result={date} label={degree ? degreeWords.line : t.line.result} papers={stillAhead(papers, today)} deadlines={deadlines} />
      <p className="mt-3 text-small text-muted-foreground">
        {date ? [(degree ? degreeWords : t.line).before(before), ...(deadlines.length > before ? [t.line.after(deadlines.length - before)] : [])].join(", ") : t.line.open(deadlines.length)}.
      </p>

      {date && (
        <div className="mt-4 border-t pt-4">
          <button
            type="button"
            role="switch"
            aria-checked={whatIf.on}
            onClick={whatIf.toggle}
            className="group/switch flex min-h-11 w-full cursor-pointer items-center gap-3 text-left font-medium sm:w-auto"
          >
            <span aria-hidden className={cn("relative h-7 w-12 shrink-0 rounded-full border border-input transition-colors duration-(--motion-base)", whatIf.on ? "bg-primary" : "bg-secondary group-hover/switch:bg-foreground/16")}>
              <span className={cn("absolute top-0.75 left-0.75 size-5 rounded-full transition-[translate,background-color] duration-(--motion-base) ease-out-soft", whatIf.on ? "translate-x-5 bg-primary-foreground" : "bg-foreground")} />
            </span>
            <span className="grow">{(degree ? degreeWords : t).whatIf.label}</span>
            <span className="font-mono text-small text-horizon">{t.whatIf.option}</span>
          </button>
          <div role="status">
            {whatIf.on && (
              <div className="mt-2 text-small">
                <p className="text-muted-foreground">{(degree ? degreeWords : t).whatIf.result(formatDate(date))}</p>
                {whatIf.changes.length ? (
                  <ul className="mt-1.5 space-y-1.5">
                    {changesShown(whatIf.changes, messages).map((c) => (
                      <li key={c.id}>
                        <span className="font-medium">{c.name}</span>
                        <span className="block text-horizon">{t.whatIf.change(c.from, c.to)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 font-medium">{t.whatIf.none}</p>
                )}
                <p className="mt-1.5 text-muted-foreground">{t.whatIf.saved}</p>
              </div>
            )}
          </div>
          {sure && <PastDatesPanel sure={sure} hidden={whatIf.on} />}
        </div>
      )}
    </section>
  );
}
