import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { cn } from "cn";
import { SpotForm } from "@/components/admin/forms";
import { buttonClass, cardClass, linkClass, Loading, one, quiet, Tag } from "@/components/admin/ui";
import { formatDate } from "@/core/chat/format";
import { daysBetween, karachiToday } from "@/core/dates";
import { loadSpotCheck } from "@/lib/admin/data";
import { adminPage } from "@/lib/admin/server";
import { messages } from "@/messages/en";

const t = messages.admin;

export default function SpotCheckPage({ searchParams }: PageProps<"/admin/spot-check">) {
  return (
    <Suspense fallback={<Loading />}>
      <SpotCheck searchParams={searchParams} />
    </Suspense>
  );
}

async function SpotCheck({ searchParams }: Pick<PageProps<"/admin/spot-check">, "searchParams">) {
  const { db } = await adminPage();
  // A new twenty every day; "Another 20" moves to the next round.
  const asked = Number(one((await searchParams).round));
  const round = Number.isSafeInteger(asked) && asked > 0 ? asked : daysBetween("2026-01-01", karachiToday()) * 100;
  const picked = await loadSpotCheck(db, round);
  return (
    <>
      <h1 className="text-h3">{t.spot.title}</h1>
      <p className="mt-1 max-w-prose text-muted-foreground">{t.spot.text}</p>
      <p className="mt-3 font-medium">{t.spot.progress(picked.filter((r) => r.marked).length, picked.length)}</p>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {picked.map((r) => (
          <li key={r.id} className={cn(cardClass, "grid content-start gap-1.5")}>
            <div className="flex flex-wrap gap-2">
              <Tag>{t.kinds[r.kind]}</Tag>
              {r.marked && <Tag tone={r.marked === "spot_match" ? "plain" : "warning"}>{t.spot.marked[r.marked]}</Tag>}
            </div>
            <h2 className="font-medium break-words">{r.name}</h2>
            <p className="text-small text-muted-foreground">{[r.by, r.country].filter(Boolean).join(", ")}</p>
            <p className="text-small">{r.deadline ? t.records.deadline(formatDate(r.deadline)) : t.records.varies}</p>
            <div className="flex flex-wrap gap-x-5">
              <a href={r.official_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {t.spot.open}
                <ExternalLink aria-hidden className="size-4" />
              </a>
              <Link href={`/admin/records/${r.kind}/${r.id}`} className={linkClass}>
                {t.spot.edit}
              </Link>
            </div>
            {!r.marked && <SpotForm kind={r.kind} id={r.id} />}
          </li>
        ))}
      </ul>
      <Link href={`/admin/spot-check?round=${round + 1}`} className={cn(buttonClass, quiet, "mt-5 w-full sm:w-auto")}>
        {t.spot.next}
      </Link>
    </>
  );
}
