"use client";

import { ArrowUpRight, BriefcaseBusiness, Check, LoaderCircle } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "cn";
import { CAMPUS_JOB, costSchema, usd, type CollegeCost } from "@/core/gradbuddy";
import { useMessages } from "@/messages/client/context";
import type { Messages } from "@/messages/en";
import { GapFigure, gapScale, GapWords } from "./gap";


function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-h3">{title}</h2>
      {children}
    </section>
  );
}

function jobLine(base: CollegeCost, job: CollegeCost, t: Messages["us"]): string {
  if (!job.gap) return t.job.closed;
  if (job.gap.kind === "monthly") return t.job.resultMonthly(usd(job.gap.gap));
  return base.gap?.kind === "years" ? t.job.result(usd(job.gap.total), usd(base.gap.total - job.gap.total)) : "";
}

/** GradBuddy's answer for one college. The campus-job button asks once more, then switches between the two. */
export function CollegeCostView({ unitid, cost: base, example }: { unitid: string; cost: CollegeCost; /** Worked out for the example subject, not for what this student wants to study. */ example: boolean }) {
  const messages = useMessages();
  const t = messages.us;
  const [job, setJob] = useState<CollegeCost | null>(null);
  const [on, setOn] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const cost = on && job ? job : base;
  const { tuition, room, other } = cost.costs;

  async function toggle() {
    if (status === "loading") return;
    if (on || job) return setOn(!on);
    setStatus("loading");
    try {
      const response = await fetch("/api/gradbuddy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ unitid, campusJob: true }) });
      if (!response.ok) throw new Error(String(response.status));
      setJob(costSchema.parse(await response.json()));
      setOn(true);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  const rows = [
    [t.costs.tuition, tuition],
    [t.costs.room, room],
    [t.costs.other, other],
    [t.costs.aid, -cost.aid],
    ...(cost.job ? ([[t.costs.job, -cost.job]] as const) : []),
  ] as const;
  const Icon = status === "loading" ? LoaderCircle : on ? Check : BriefcaseBusiness;

  return (
    <>
      <section aria-label={t.section} className="clock-card dark mt-6 rounded-panel px-5 py-6 text-foreground sm:px-8 sm:py-8">
        <div className="grid gap-x-12 gap-y-6 md:grid-cols-2">
          <GapFigure cost={cost} t={t} scale={gapScale(base.gap)} />
          <div className="space-y-3 md:pt-1">
            <div>
              <GapWords cost={cost} t={t} />
            </div>
            {cost.aid === 0 && <p className="text-small text-muted-foreground">{t.aidNote}</p>}
          </div>
        </div>
        <div className="mt-6 border-t pt-5">
          <button
            type="button"
            aria-pressed={on}
            onClick={toggle}
            className={cn(
              "inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 font-medium transition-[background-color,scale] duration-(--motion-fast) active:scale-97 sm:w-auto",
              on ? "bg-primary text-primary-foreground hover:bg-primary/85" : "bg-secondary hover:bg-foreground/16",
            )}
          >
            <Icon aria-hidden className={cn("size-5", status === "loading" && "animate-spin")} />
            {t.job.button}
          </button>
          <p className="mt-2 text-small text-muted-foreground">{t.job.text(usd(CAMPUS_JOB))}</p>
          <p role="status" className="mt-1 text-small font-medium empty:hidden">
            {status === "loading" ? t.job.loading : status === "error" ? t.job.error : on && job ? jobLine(base, job, t) : ""}
          </p>
        </div>
      </section>

      <div className="mt-10 grid gap-x-12 gap-y-10 md:grid-cols-2">
        <Block title={t.costs.title}>
          <dl className="divide-y rounded-card border bg-card">
            {rows.map(([label, amount]) => (
              <div key={label} className="flex justify-between gap-4 px-4 py-3">
                <dt>{label}</dt>
                <dd className="font-mono">{usd(amount || 0)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 px-4 py-3 font-medium">
              <dt>{t.costs.left}</dt>
              <dd className="font-mono">{usd(Math.max(tuition + room + other - cost.aid - cost.job, 0))}</dd>
            </div>
          </dl>
        </Block>

        {cost.pay && (
          <Block title={t.pay.title}>
            <p className="font-heading text-stat">{usd(cost.pay.amount)}</p>
            <p className="mt-1">{cost.pay.scope === "college" ? t.pay.college(cost.major.name, cost.college) : t.pay.national(cost.major.name)}</p>
            <p className="mt-2 text-small text-muted-foreground">{example ? t.pay.example(cost.major.name) : cost.major.matched ? t.pay.matched(cost.major.name) : t.pay.fallback(cost.major.name)}</p>
          </Block>
        )}
      </div>

      {cost.fixes.length > 0 && (
        <div className="mt-10">
          <Block title={t.fixes}>
            <ol className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
              {cost.fixes.map((fix) => (
                <li key={fix.key} className="rise rounded-card border bg-card p-4">
                  <h3 className="font-sans text-body font-medium">{fix.title}</h3>
                  <p className="mt-1 text-small">{fix.body}</p>
                  {fix.amount && <p className="mt-2 text-small text-muted-foreground">{fix.amount}</p>}
                </li>
              ))}
            </ol>
          </Block>
        </div>
      )}

      <div className="mt-10 border-t pt-6">
        <a
          href={cost.link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-center font-medium text-primary-foreground transition-[background-color,scale] duration-(--motion-fast) hover:bg-primary/85 active:scale-97 sm:w-auto"
        >
          {t.link}
          <ArrowUpRight aria-hidden className="size-4 shrink-0" />
        </a>
        <p className="mt-3 text-small text-muted-foreground">{cost.link.note}</p>
        <p className="mt-1 text-small text-muted-foreground">{t.source}</p>
      </div>
    </>
  );
}
