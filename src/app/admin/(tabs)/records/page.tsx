import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { cn } from "cn";
import { buttonClass, cardClass, ChipLink, Done, inputClass, linkClass, Loading, one, primary, quiet, Tag } from "@/components/admin/ui";
import { formatDate } from "@/core/chat/format";
import { loadRecords } from "@/lib/admin/data";
import { adminPage } from "@/lib/admin/server";
import { messages } from "@/messages/en";

const t = messages.admin;
const SHOWN = 40;
const VIEWS = ["all", "scholarship", "competition", "recheck"] as const;

export default function RecordsPage({ searchParams }: PageProps<"/admin/records">) {
  return (
    <Suspense fallback={<Loading />}>
      <Records searchParams={searchParams} />
    </Suspense>
  );
}

async function Records({ searchParams }: Pick<PageProps<"/admin/records">, "searchParams">) {
  const { db } = await adminPage();
  const params = await searchParams;
  const q = (one(params.q) ?? "").trim();
  const view = VIEWS.find((v) => v === one(params.view)) ?? "all";
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = (await loadRecords(db)).filter((r) => {
    const text = `${r.name} ${r.by ?? ""} ${r.country}`.toLowerCase();
    return (view === "all" || (view === "recheck" ? r.needs_recheck : r.kind === view)) && words.every((w) => text.includes(w));
  });
  const at = (v: string) => `/admin/records?${new URLSearchParams({ view: v, ...(q && { q }) })}`;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h3">{t.records.title}</h1>
        <div className="grid w-full gap-2 sm:flex sm:w-auto">
          {(["scholarship", "competition"] as const).map((kind) => (
            <Link key={kind} href={`/admin/records/${kind}/new`} className={cn(buttonClass, quiet)}>
              {t.records.add[kind]}
            </Link>
          ))}
        </div>
      </div>
      <Done done={one(params.done)} />
      <form action="/admin/records" className="mt-4 flex gap-2">
        <input type="hidden" name="view" value={view} />
        <input name="q" type="search" defaultValue={q} aria-label={t.records.search} placeholder={t.records.search} className={inputClass} />
        <button className={cn(buttonClass, primary)}>{t.records.searchButton}</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <ChipLink key={v} href={at(v)} on={v === view}>
            {t.records.kinds[v]}
          </ChipLink>
        ))}
      </div>
      <p className="mt-5 text-muted-foreground">{found.length ? t.records.count(found.length, SHOWN) : t.records.none}</p>
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {found.slice(0, SHOWN).map((r) => (
          <li key={r.id} className={cn(cardClass, "grid content-start gap-1.5")}>
            <div className="flex flex-wrap gap-2">
              <Tag>{t.kinds[r.kind]}</Tag>
              {r.needs_recheck && <Tag tone="warning">{t.records.needsRecheck}</Tag>}
            </div>
            <Link href={`/admin/records/${r.kind}/${r.id}`} className={`${linkClass} break-words`}>
              {r.name}
            </Link>
            <p className="text-small text-muted-foreground">{[r.by, r.country].filter(Boolean).join(", ")}</p>
            <p className="text-small">{r.deadline ? t.records.deadline(formatDate(r.deadline)) : t.records.varies}</p>
            <p className="text-small break-words text-muted-foreground">{t.records.checked(formatDate(r.last_checked), r.checked_by)}</p>
            <a href={r.official_url} target="_blank" rel="noopener noreferrer" className={`${linkClass} text-small`}>
              {t.spot.open}
              <ExternalLink aria-hidden className="size-4" />
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
