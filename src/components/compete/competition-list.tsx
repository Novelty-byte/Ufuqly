"use client";

import { LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "cn";
import { CLASSES, TIERS, type CompetitionGroup, type CompetitionPage, type SchoolClass, type Tier } from "@/core/compete";
import type { IsoDate } from "@/core/types";
import { useMessages } from "@/messages/client/context";
import { CompetitionCard } from "./competition-card";

const GROUPS: CompetitionGroup[] = ["you", "open", "closed", "other"];

const chipClass =
  "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border px-4 py-2 text-small font-medium transition-[background-color,border-color,scale] duration-(--motion-fast) active:scale-97";
const chipOn = "border-transparent bg-primary text-primary-foreground";
const chipOff = "bg-card hover:border-link";

type Filter = { tier: Tier | null; schoolClass: SchoolClass | null; hackathons: boolean };

/** `mine`: this browser has a profile, so the server puts what fits it first. `saved`: the ids the student saved. */
export function CompetitionList({ first, schoolClass, mine, today, saved }: { first: CompetitionPage; schoolClass: SchoolClass | null; mine: boolean; today: IsoDate; saved: readonly string[] }) {
  const messages = useMessages();
  const t = messages.compete;
  const [filter, setFilter] = useState<Filter>({ tier: null, schoolClass, hackathons: false });
  const [list, setList] = useState({ ...first, page: 0 });
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const retry = useRef<() => void>(() => {});
  const latest = useRef<AbortController>(null);

  /** One page from the server. A newer request replaces one still on its way. */
  async function load(next: Filter, page: number) {
    latest.current?.abort();
    const request = (latest.current = new AbortController());
    retry.current = () => void load(next, page);
    setFilter(next);
    setState("loading");
    const query = new URLSearchParams({ page: String(page), ...(next.tier && { tier: next.tier }), ...(next.schoolClass && { class: String(next.schoolClass) }), ...(next.hackathons && { hackathons: "1" }), ...(mine && { mine: "1" }) });
    try {
      const response = await fetch(`/api/competitions?${query}`, { signal: request.signal });
      if (!response.ok) throw new Error(String(response.status));
      const got = (await response.json()) as CompetitionPage;
      setList((was) => ({ ...got, page, items: page === 0 ? got.items : [...was.items, ...got.items] }));
      setState("idle");
    } catch {
      if (!request.signal.aborted) setState("failed");
    }
  }

  return (
    <section aria-label={t.title} className="mt-8">
      <div className="grid gap-4 sm:flex sm:flex-wrap sm:gap-x-10">
        <Chips label={t.typeLabel}>
          {[false, true].map((hackathons) => (
            <button key={String(hackathons)} type="button" aria-label={hackathons ? undefined : t.types.allLabel} aria-pressed={filter.hackathons === hackathons} onClick={() => load({ ...filter, hackathons }, 0)} className={cn(chipClass, filter.hackathons === hackathons ? chipOn : chipOff)}>
              {hackathons ? t.types.hackathons : t.types.all}
            </button>
          ))}
        </Chips>
        <Chips label={t.classLabel}>
          {CLASSES.map((n) => (
            <button key={n} type="button" aria-label={t.className(n)} aria-pressed={filter.schoolClass === n} onClick={() => load({ ...filter, schoolClass: filter.schoolClass === n ? null : n }, 0)} className={cn(chipClass, filter.schoolClass === n ? chipOn : chipOff)}>
              {n}
            </button>
          ))}
        </Chips>
        <Chips label={t.tierLabel}>
          {[null, ...TIERS].map((tier) => (
            <button key={tier} type="button" aria-label={tier ? t.tier(tier) : undefined} aria-pressed={filter.tier === tier} onClick={() => load({ ...filter, tier }, 0)} className={cn(chipClass, filter.tier === tier ? chipOn : chipOff)}>
              {tier ?? t.allTiers}
            </button>
          ))}
        </Chips>
      </div>
      <p className="mt-3 text-small text-muted-foreground">{t.tiers[filter.tier ?? "all"]}</p>
      <p role="status" className="mt-1 text-small text-muted-foreground">
        {state === "loading" ? t.loading : list.total === 0 ? (mine && filter.hackathons && filter.schoolClass === schoolClass ? t.noneFit : t.none) : t.count(list.total)}
      </p>

      <div aria-busy={state === "loading"} className={cn("transition-opacity duration-(--motion-base)", state === "loading" && list.page === 0 && "opacity-60")}>
        {GROUPS.map((group) => {
          const items = list.items.filter((c) => c.group === group);
          if (items.length === 0) return null;
          return (
            <section key={group} data-group={group} className="mt-7">
              <h2 className="text-h3">{group !== "open" ? t.groups[group] : list.items.some((c) => c.group === "you") ? t.groups.more : t.groups.open(filter.schoolClass)}</h2>
              {group === "closed" && <p className="mt-1 text-small text-muted-foreground">{t.closedText}</p>}
              <ul className="mt-4 grid items-start gap-3 md:grid-cols-2">
                {items.map((c) => (
                  <li key={c.id} className="rise">
                    <CompetitionCard c={c} today={today} saved={saved.includes(c.id)} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {state === "failed" && (
        <p role="alert" className="mt-5 text-small text-destructive">
          {t.failed}
        </p>
      )}
      {(list.more || state === "failed") && (
        <button
          type="button"
          disabled={state === "loading"}
          onClick={() => (state === "failed" ? retry.current() : load(filter, list.page + 1))}
          className="mt-5 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-secondary px-5 py-2.5 font-medium transition-[background-color,scale] duration-(--motion-fast) hover:bg-foreground/12 active:scale-97 disabled:cursor-default sm:w-auto"
        >
          {state === "loading" && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
          {state === "failed" ? t.again : t.more}
        </button>
      )}
    </section>
  );
}

function Chips({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-label text-muted-foreground">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}
