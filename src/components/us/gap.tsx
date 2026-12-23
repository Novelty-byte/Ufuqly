import { usd, type CollegeCost, type Gap } from "@/core/gradbuddy";
import type { Messages } from "@/messages/en";

/** The largest bar's amount. The campus-job view keeps the first view's scale, so its bars get shorter. */
export const gapScale = (gap: Gap | null): number => (!gap ? 1 : gap.kind === "years" ? Math.max(...gap.years.map((y) => y.amount), 1) : Math.max(gap.need, gap.budget, 1));

/** The gap in one number, then as bars: a year each, or the budget against what the loans need. */
export function GapFigure({ cost, t, scale = gapScale(cost.gap) }: { cost: CollegeCost; t: Messages["us"]; scale?: number }) {
  const { gap } = cost;
  if (!gap) return null;
  const years = gap.kind === "years";
  const rows = years ? gap.years.map((y) => ({ label: t.year(y.year), amount: y.amount })) : [{ label: t.budget, amount: gap.budget }, { label: t.need, amount: gap.need }];
  return (
    <div data-gap={gap.kind}>
      <p className="text-muted-foreground">{!years ? t.monthly : cost.job ? t.gapJob : t.gap}</p>
      <p className="mt-1 font-heading text-[clamp(2.25rem,11vw,4rem)] leading-tight tracking-[-0.04em] tabular-nums">{usd(years ? gap.total : gap.gap)}</p>
      {years && <p className="font-mono text-small text-horizon">{t.over(gap.years.length)}</p>}
      <dl className="gap-bars mt-5 text-small">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="contents">
              <span aria-hidden className="gap-bar">
                <i style={{ width: `${Math.max((row.amount / scale) * 100, 1)}%` }} />
              </span>
              <span className="text-right font-mono">{usd(row.amount)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** GradBuddy's own words about the plan, always shown with it. They can suggest a private loan, so ours follow. */
export function GapWords({ cost, t }: { cost: CollegeCost; t: Messages["us"] }) {
  return (
    <>
      <p className="font-medium">{cost.title}</p>
      <p className="mt-1 text-small text-muted-foreground">{cost.lead}</p>
      {/private loan/i.test(cost.lead) && <p className="mt-3 text-small text-muted-foreground">{t.loanNote}</p>}
    </>
  );
}
