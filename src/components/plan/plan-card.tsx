import { ArrowUpRight, CircleAlert, ListChecks, TriangleAlert } from "lucide-react";
import { Link } from "@/components/flight/link";
import { formatDate } from "@/core/chat/format";
import { ruleText } from "@/core/chat/reply";
import { closesSoon, daysBetween } from "@/core/dates";
import type { LaneResult } from "@/core/lanes";
import { closedRound } from "@/core/last-round";
import type { PlanCompetition, PlanRecord, Readiness, SavedItem } from "@/core/plan";
import type { TodoCount } from "@/core/todo";
import { COVERAGE_ITEMS, type CoverageValue, type IsoDate } from "@/core/types";
import { useMessages } from "@/messages/client/context";
import type { Messages } from "@/messages/en";


export type PlanItem = SavedItem & { record: PlanRecord; readiness: Readiness[]; free: boolean };

/** "tuition, living stipend and flights": what a record covers fully, or partly. */
export function coveredList(record: Pick<PlanRecord, "coverage">, value: CoverageValue, messages: Messages): string {
  return messages.chat.list(COVERAGE_ITEMS.filter((item) => record.coverage[item] === value).map((item) => messages.chat.coverage[item]));
}

/** A link to an official page, always in a new tab. */
export function OfficialLink({ href, label, note, children }: { href: string; /** The spoken name, where the words alone don't say which page. */ label?: string; /** A second line inside the link. */ note?: string; children: string }) {
  const lastWord = children.lastIndexOf(" ") + 1;
  const line = "underline decoration-link/40 group-hover/link:decoration-link";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="group/link inline-block min-h-11 content-center font-medium text-link"
    >
      <span className={line}>{children.slice(0, lastWord)}</span>
      {/* the arrow stays on the last word's line */}
      <span className="whitespace-nowrap">
        <span className={line}>{children.slice(lastWord)}</span>
        <ArrowUpRight aria-hidden className="ml-1 inline size-4 transition-transform group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5" />
      </span>
      {note && <span className="block font-normal text-muted-foreground">{note}</span>}
    </a>
  );
}

function DeadlineLine({ record, lane, today, lastResult }: { record: PlanRecord; lane: LaneResult; today: IsoDate; lastResult?: IsoDate }) {
  const messages = useMessages();
  const t = messages.plan.card;
  if (!record.deadline) return null;
  const date = formatDate(record.deadline);
  if (lane.placement === "next_cycle") {
    const last = closedRound(record, lastResult, today);
    return (
      <p className="text-small text-muted-foreground">
        {record.deadline < today ? t.lastDeadline(date) : t.thisDeadline(date)}
        <span className="block">{t.nextUnknown}</span>
        {record.deadline >= today && lane.papersBy && <span className="mt-1.5 block text-foreground">{t.tooLate(formatDate(lane.papersBy))}</span>}
        {last && lastResult && <span className="mt-1.5 block text-foreground">{t.lastRound[last](formatDate(lastResult))}</span>}
      </p>
    );
  }
  return (
    <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-mono text-small">
      <span>{date}</span>
      <span className={closesSoon(today, record.deadline) ? "font-medium text-warning" : "text-muted-foreground"}>{t.daysLeft(daysBetween(today, record.deadline))}</span>
    </p>
  );
}

export function PlanCard({
  item,
  lane,
  today,
  resultDate,
  wait = [],
  movedFrom,
  degree = false,
  own = true,
  todo,
  lastResult,
}: {
  item: PlanItem;
  lane: LaneResult;
  today: IsoDate;
  /** Shown on "Deadline set by each university" cards, to compare with the university's own date. */
  resultDate: IsoDate | null;
  wait?: PlanCompetition[];
  /** The what-if moved this card here from another lane. */
  movedFrom?: string;
  /** On the Master's path the student waits for a degree, not a board result, and GradBuddy's costs are for a bachelor's. */
  degree?: boolean;
  /** Our own pages about a scholarship open only from the student's own plan, so the example plan has the official links. A US college's costs are open to everyone. */
  own?: boolean;
  /** How far the student is with its to-do list, on their own plan. */
  todo?: TodoCount;
  /** The board's newest real result date, for students whose papers go through IBCC. */
  lastResult?: IsoDate;
}) {
  const messages = useMessages();
  const t = messages.plan.card;
  const { record } = item;
  const varies = lane.placement === "deadline_varies";
  const full = coveredList(record, "yes", messages);
  const partly = coveredList(record, "partly", messages);
  const gaps = item.readiness.flatMap((r) => (r.status === "met" ? [] : [t.gap[r.status](r.requirement.text)]));
  const limits = record.groups_allowed && !/^any$/i.test(record.groups_allowed.trim()) ? record.groups_allowed : null;

  return (
    <article className="card-line group/card rounded-card border bg-card p-4 text-small transition-[border-color,box-shadow] duration-(--motion-base) focus-within:border-link hover:border-link/60 hover:shadow-[0_10px_24px_-16px_rgb(14_21_48/45%)]">
      {movedFrom && <p className="mb-2 w-fit rounded-full bg-primary px-2.5 py-0.5 text-label text-primary-foreground">{messages.plan.clock.whatIf.moved(movedFrom)}</p>}
      <DeadlineLine record={record} lane={lane} today={today} lastResult={lastResult} />
      <h3 className="mt-1.5 font-sans text-body leading-snug font-medium text-balance">
        {/* the link covers the whole card; the links below sit above it */}
        {own ? (
          <Link href={`/s/${record.id}`} className="after:absolute after:inset-0 after:rounded-card after:content-[''] group-hover/card:underline">
            {record.name}
          </Link>
        ) : (
          record.name
        )}
      </h3>
      <p className="text-muted-foreground">
        {record.provider}, {record.country}
      </p>
      <div className="mt-2.5 space-y-1">
        {full && <p>{t.covers(full)}</p>}
        {partly && <p>{t.partly(partly)}</p>}
        {(varies || lane.placement === "apply_now_send_later" || lane.placement === "apply_now_upload_by") && <p>{ruleText(record.result_rule, messages, degree)}</p>}
        {varies && <p>{t.varies}</p>}
        {varies && resultDate && <p>{(degree ? messages.plan.degree.card : t.result)(formatDate(resultDate))}</p>}
        {limits && <p>{t.openTo(limits)}</p>}
      </div>
      {(lane.ibccTight || gaps.length > 0) && (
        <ul className="mt-2.5 space-y-1">
          {gaps.map((gap) => (
            <li key={gap} className="flex gap-1.5">
              <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-link" />
              {gap}
            </li>
          ))}
          {lane.ibccTight && lane.papersBy && (
            <li className="flex gap-1.5 text-warning">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t.tight(formatDate(lane.papersBy))}
            </li>
          )}
        </ul>
      )}
      <div className="relative z-1 mt-1 flex w-fit flex-wrap gap-x-5">
        <OfficialLink href={record.official_url} label={t.officialFor(record.name)}>
          {t.official}
        </OfficialLink>
        {todo && (
          <Link href={`/s/${record.id}#todo`} aria-label={messages.todo.linkFor(record.name, todo.done, todo.total)} className="inline-flex min-h-11 items-center gap-1.5 font-medium text-link underline decoration-link/40 hover:decoration-link">
            <ListChecks aria-hidden className="size-4 shrink-0" />
            {messages.todo.link(todo.done, todo.total)}
          </Link>
        )}
        {record.college_unitid && !degree && (
          <Link href={`/us/${record.college_unitid}`} aria-label={messages.us.planLinkFor(record.name)} className="inline-flex min-h-11 items-center font-medium text-link underline decoration-link/40 hover:decoration-link">
            {messages.us.planLink}
          </Link>
        )}
      </div>
      {wait.length > 0 && (
        <div className="relative z-1 mt-1 border-t pt-3">
          <p className="font-medium">{t.wait}:</p>
          <ul className="mt-1 space-y-2">
            {wait.map((c) => (
              <li key={c.id}>
                <OfficialLink href={c.official_url} note={[c.classes, t.by(formatDate(c.deadline))].filter(Boolean).join(", ")}>
                  {c.name}
                </OfficialLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}
