import { ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { RecheckForm, RecordForm } from "@/components/admin/forms";
import { BackLink, cardClass, linkClass, Loading, Tag } from "@/components/admin/ui";
import { FIELDS, toForm } from "@/core/admin/record";
import { formatDate } from "@/core/chat/format";
import { loadRecord } from "@/lib/admin/data";
import { adminPage } from "@/lib/admin/server";
import { messages } from "@/messages/en";

const t = messages.admin;

export default function RecordPage({ params }: PageProps<"/admin/records/[kind]/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Record params={params} />
    </Suspense>
  );
}

/** One live record to edit, or an empty form at /admin/records/<kind>/new. */
async function Record({ params }: Pick<PageProps<"/admin/records/[kind]/[id]">, "params">) {
  const { db } = await adminPage();
  const { kind, id } = await params;
  if (kind !== "scholarship" && kind !== "competition") notFound();
  const adding = id === "new";
  const live = !adding && z.uuid().safeParse(id).success ? await loadRecord(db, kind, id) : null;
  return (
    <>
      <BackLink href="/admin/records">{t.records.back}</BackLink>
      <h1 className="mt-1 text-h3 break-words">{adding ? t.records.add[kind] : live ? String(live.name) : t.records.missing}</h1>
      {live && (
        <div className="mt-2 mb-4 grid gap-2">
          <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
            {t.records.checked(formatDate(String(live.last_checked)), live.checked_by as string | null)}
            {live.needs_recheck === true && <Tag tone="warning">{t.records.needsRecheck}</Tag>}
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a href={String(live.official_url)} target="_blank" rel="noopener noreferrer" className={linkClass}>
              {t.review.open}
              <ExternalLink aria-hidden className="size-4" />
            </a>
            {live.needs_recheck !== true && <RecheckForm kind={kind} id={id} />}
          </div>
        </div>
      )}
      {(adding || live) && (
        <div className={`${cardClass} mt-4 max-w-3xl pb-0 sm:pb-0`}>
          <RecordForm kind={kind} id={live ? id : null} fields={FIELDS[kind]} values={toForm(kind, live ?? {})} />
        </div>
      )}
    </>
  );
}
