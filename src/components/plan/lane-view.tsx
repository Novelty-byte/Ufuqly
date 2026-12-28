"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import { Link } from "@/components/flight/link";
import { LANE_GROUPS, type LaneGroup } from "@/core/plan";
import type { TodoDone } from "@/core/todo";
import { useMessages } from "@/messages/client/context";
import { SwitchChip } from "./switch-chip";
import { useLanes, type PlanData } from "./use-lanes";

/** On a phone the bar is wider than the screen: it starts with the open category in sight. */
const showTab = (tab: HTMLElement | null) => {
  if (tab?.parentElement) tab.parentElement.scrollLeft = tab.offsetLeft - 4;
};

/** One category of a plan on its own page: "Apply now", "After your result" or "Next cycle", with every card. */
export function LaneView(props: ComponentProps<typeof Lane>) {
  // Next keeps the pages a visitor left. A link here starts anew; Back finds the switches as they were.
  const { bfcacheId } = useRouter();
  return <Lane key={bfcacheId} {...props} />;
}

function Lane({ plan, group, base, todo }: { plan: PlanData; group: LaneGroup; /** The plan's own address. */ base: string; todo: TodoDone | null }) {
  const messages = useMessages();
  const t = messages.plan;
  const address = useSearchParams(); // not the server's copy of it: that can be an earlier visit's
  const { late, free, toggleLate, toggleFree, degree, lane, query } = useLanes(plan, todo, { late: address.get("late") === "1", free: address.get("free") === "1" });
  const { title, text, empty, count, cards } = lane(group);
  return (
    <main className="@container mx-auto max-w-6xl px-4 pt-6 pb-16 sm:px-6 sm:pt-10">
      <Link href={base} className="inline-flex min-h-11 items-center gap-1.5 font-medium text-link underline decoration-link/40 hover:decoration-link">
        <ArrowLeft aria-hidden className="size-4" />
        {todo ? messages.scholarship.back : messages.example.title}
      </Link>
      <h1 className="mt-3 flex items-baseline gap-3 text-h2">
        {title}
        <span className="font-mono text-body tracking-normal text-muted-foreground">{count}</span>
      </h1>
      <p className="mt-2 mb-6 max-w-prose text-lead text-muted-foreground">{text}</p>
      <nav aria-label={t.jump} className="lane-nav lane-tabs">
        {LANE_GROUPS.map((g) => (
          <Link key={g} href={`${base}/${g}${query}`} aria-current={g === group ? "page" : undefined} ref={g === group ? showTab : undefined}>
            {lane(g).title}
            <span className="font-mono text-label">{lane(g).count}</span>
          </Link>
        ))}
      </nav>
      <div className="mb-6 flex flex-wrap gap-2">
        <SwitchChip on={free} toggle={toggleFree}>
          {t.filter.label}
        </SwitchChip>
        {!plan.ctx.inHand && plan.ctx.resultDate && (
          <SwitchChip on={late} toggle={toggleLate}>
            {`${(degree?.whatIf ?? t.clock.whatIf).label} (${t.clock.whatIf.option})`}
          </SwitchChip>
        )}
      </div>
      {count === 0 ? (
        <p className="rounded-card border border-dashed px-4 py-5 text-small text-muted-foreground">{empty}</p>
      ) : (
        <ul className="grid items-start gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3">{cards()}</ul>
      )}
    </main>
  );
}
