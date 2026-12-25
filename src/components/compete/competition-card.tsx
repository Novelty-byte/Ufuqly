"use client";

import { cn } from "cn";
import { Link } from "@/components/flight/link";
import { OfficialLink } from "@/components/plan/plan-card";
import { SaveButton } from "@/components/saved/save-button";
import { formatDate } from "@/core/chat/format";
import { dateText, whoText, type CompetitionItem } from "@/core/compete";
import { closesSoon, daysBetween } from "@/core/dates";
import type { IsoDate } from "@/core/types";
import { useMessages } from "@/messages/client/context";

type Shown = { c: CompetitionItem; today: IsoDate; saved: boolean };

export function TierBadge({ tier }: { tier: string }) {
  const t = useMessages().compete;
  return <span className={cn("grid h-7 shrink-0 place-items-center rounded-full px-2.5 text-label", tier === "S" ? "bg-foreground text-background" : "bg-secondary")}>{t.tier(tier)}</span>;
}

export function CompetitionCard({ c, today, saved }: Shown) {
  return (
    <article className="card-line rounded-card border bg-card p-4 text-small">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-sans text-body leading-snug font-medium text-balance">
          <Link href={`/c/${c.id}`} className="-my-2 block py-2 underline decoration-transparent transition-[text-decoration-color] duration-(--motion-fast) hover:decoration-link">
            {c.name}
          </Link>
        </h3>
        <TierBadge tier={c.tier} />
      </div>
      <CompetitionDetails c={c} today={today} saved={saved} />
    </article>
  );
}

/** Everything we have about a competition, the same on its card and on its own page. */
export function CompetitionDetails({ c, today, saved }: Shown) {
  const messages = useMessages();
  const t = messages.compete;
  const names = { ...messages.chat.groups, ...messages.chat.fields };
  const open = c.deadline >= today;
  const rows: [string, string | null][] = [
    [t.card.who, whoText(c, messages)],
    [t.card.subject, c.subject],
    [t.card.dates, dateText(c.contestDates)],
    [t.card.fee, c.entryFee],
    [t.card.leadsTo, c.leadsTo],
  ];
  return (
    <>
      <p className="text-muted-foreground">{[c.runBy, c.country].filter(Boolean).join(", ")}</p>
      {c.group === "you" && <p className="mt-1 font-medium text-link">{t.card.fits(c.fits.map((f) => names[f]).join(", "))}</p>}
      <p className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <span>
          {open ? `${t.card.deadline} ` : ""}
          <span className="font-mono">{open ? formatDate(c.deadline) : t.card.closed(formatDate(c.deadline))}</span>
        </span>
        {open && <span className={cn("font-mono", closesSoon(today, c.deadline) ? "font-medium text-warning" : "text-muted-foreground")}>{t.card.daysLeft(daysBetween(today, c.deadline))}</span>}
      </p>
      {c.openDate && c.openDate > today && <p>{t.card.opens(formatDate(c.openDate))}</p>}
      <dl className="mt-3 grid grid-cols-[4.75rem_1fr] gap-x-3 gap-y-1.5">
        {rows.map(([label, value]) =>
          value ? (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 wrap-break-word">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3">
        <OfficialLink href={c.officialUrl} label={messages.plan.card.officialFor(c.name)}>
          {t.card.official}
        </OfficialLink>
        <SaveButton kind="competition" id={c.id} name={c.name} saved={saved} />
      </div>
      <p className="mt-1 text-label font-normal text-muted-foreground">{t.card.checked(formatDate(c.lastChecked))}</p>
    </>
  );
}
