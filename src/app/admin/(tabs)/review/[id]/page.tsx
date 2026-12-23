import { ExternalLink, TriangleAlert } from "lucide-react";
import { Suspense } from "react";
import { z } from "zod";
import { ReviewForm } from "@/components/admin/forms";
import { BackLink, cardClass, ChipLink, linkClass, Loading, one, Tag } from "@/components/admin/ui";
import { changedFields, FIELDS, overlay, toForm, warningsFor, webUrl } from "@/core/admin/record";
import { loadItem } from "@/lib/admin/data";
import { adminPage } from "@/lib/admin/server";
import { messages } from "@/messages/en";

const t = messages.admin;

export default function ReviewPage(props: PageProps<"/admin/review/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Review {...props} />
    </Suspense>
  );
}

async function Review({ params, searchParams }: PageProps<"/admin/review/[id]">) {
  const { db } = await adminPage();
  const id = z.uuid().safeParse((await params).id);
  const found = id.success ? await loadItem(db, id.data) : null;
  if (!found) {
    return (
      <>
        <BackLink href="/admin">{t.queue.back}</BackLink>
        <h1 className="mt-2 text-h3">{t.queue.gone}</h1>
        <p className="mt-1 text-muted-foreground">{t.queue.goneText}</p>
      </>
    );
  }
  const { item, live, known } = found;
  const { kind, extracted_json: proposed } = item;
  const as = item.change_type === "possible_duplicate" && one((await searchParams).as) === "new" ? "new" : "merge";
  const target = as === "merge" && item.change_type !== "new" ? live : null;
  const values = target ? overlay(kind, target, proposed) : proposed;
  const warnings = warningsFor(kind, values, item.source_url, known);
  const page = `/admin/review/${item.id}`;
  return (
    <>
      <BackLink href="/admin">{t.queue.back}</BackLink>
      <div className="mt-1 flex flex-wrap gap-2">
        <Tag tone={item.change_type === "new" ? "plain" : "warning"}>{t.queue.types[item.change_type]}</Tag>
        <Tag>{t.kinds[kind]}</Tag>
      </div>
      <h1 className="mt-3 text-h3 break-words">{item.name ?? String(proposed.name ?? t.queue.unnamed)}</h1>
      {target && <p className="mt-1 text-muted-foreground">{t.review.changed(changedFields(kind, target, values).length)}</p>}
      {warnings.length > 0 && (
        <ul className="mt-4 grid gap-2 rounded-card bg-warning/10 p-4 text-warning">
          {warnings.map((w) => (
            <li key={w} className="flex gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
              {t.review.warnings[w]}
            </li>
          ))}
        </ul>
      )}
      {item.change_type === "possible_duplicate" && live && (
        <div className="mt-4">
          <p className="mb-2 font-medium">{t.review.duplicate}</p>
          <div className="flex flex-wrap gap-2">
            <ChipLink href={page} on={as === "merge"}>
              {t.review.merge(String(live.name))}
            </ChipLink>
            <ChipLink href={`${page}?as=new`} on={as === "new"}>
              {t.review.isNew}
            </ChipLink>
          </div>
        </div>
      )}
      <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
        <section aria-labelledby="official" className={`${cardClass} min-w-0 lg:sticky lg:top-4`}>
          <h2 id="official" className="font-medium">
            {t.review.official}
          </h2>
          {webUrl(item.source_url) && (
            <a href={item.source_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
              {t.review.open}
              <ExternalLink aria-hidden className="size-4" />
            </a>
          )}
          {/* The page's own text: shown as text, never as markup. */}
          <div tabIndex={0} role="group" aria-labelledby="official" className="mt-2 max-h-72 overflow-y-auto rounded-xl bg-background p-3 text-small break-words whitespace-pre-wrap lg:max-h-[70dvh]">
            {item.raw_markdown || t.review.noText}
          </div>
        </section>
        <section aria-label={t.kinds[kind]} className={`${cardClass} min-w-0 pb-0 sm:pb-0`}>
          <ReviewForm key={as} queue={item.id} as={as} fields={FIELDS[kind]} values={toForm(kind, values)} live={target && toForm(kind, target)} />
        </section>
      </div>
    </>
  );
}
