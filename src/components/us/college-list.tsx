import { ArrowRight } from "lucide-react";
import { Link } from "@/components/flight/link";
import { usd, yearCost } from "@/core/gradbuddy";
import type { OpenCollege } from "@/lib/gradbuddy/open";
import type { Messages } from "@/messages/en";

/** US colleges with what a year costs. `pay` adds the first-year pay of the example subject, for a visitor. */
export function CollegeList({ colleges, t, pay = false }: { colleges: readonly OpenCollege[]; t: Messages["us"]["index"]; pay?: boolean }) {
  return (
    <ul className="mt-6 space-y-3">
      {colleges.map(({ unitid, name, cost }) => (
        <li key={unitid}>
          <Link href={`/us/${unitid}`} className="card-line group/go flex min-h-16 items-center justify-between gap-4 rounded-card border bg-card px-5 py-4 transition-colors hover:border-link/60">
            <span className="min-w-0">
              <span className="block font-medium text-balance">{cost?.college ?? name}</span>
              {pay && cost?.pay?.scope === "college" && <span className="mt-0.5 block text-small text-muted-foreground">{t.pay(usd(cost.pay.amount))}</span>}
            </span>
            <span className="flex shrink-0 items-center gap-4">
              {cost && (
                <span className="text-right">
                  <span className="block font-mono font-medium">{usd(yearCost(cost))}</span>
                  <span className="block text-small text-muted-foreground">{t.year}</span>
                </span>
              )}
              <ArrowRight aria-hidden className="size-5 shrink-0 text-link transition-transform group-hover/go:translate-x-1" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
