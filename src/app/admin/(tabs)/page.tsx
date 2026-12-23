import Link from "next/link";
import { Suspense } from "react";
import { Done, Loading, one, Tag } from "@/components/admin/ui";
import { formatDate } from "@/core/chat/format";
import { hostOf } from "@/core/check/links";
import { karachiToday } from "@/core/dates";
import { loadQueue, type QueueRow } from "@/lib/admin/data";
import { adminPage } from "@/lib/admin/server";
import { messages } from "@/messages/en";

const t = messages.admin;

export default function QueuePage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<Loading />}>
      <Queue searchParams={searchParams} />
    </Suspense>
  );
}

async function Queue({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  const { db } = await adminPage();
  const all = await loadQueue(db);
  const [pending, skipped] = [all.filter((r) => r.status === "pending"), all.filter((r) => r.status === "skipped")];
  return (
    <>
      <h1 className="text-h3">{pending.length ? t.queue.waiting(pending.length) : t.queue.empty}</h1>
      {!pending.length && <p className="mt-1 text-muted-foreground">{t.queue.emptyText}</p>}
      <Done done={one((await searchParams).done)} />
      <Items items={pending} />
      {skipped.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lead font-medium">{t.queue.skipped}</h2>
          <Items items={skipped} />
        </section>
      )}
    </>
  );
}

function Items({ items }: { items: readonly QueueRow[] }) {
  return (
    <ul className="mt-4 grid gap-3 md:grid-cols-2">
      {items.map((r) => (
        <li key={r.id}>
          <Link href={`/admin/review/${r.id}`} className="grid h-full content-start gap-2 rounded-card border bg-card p-4 transition-[border-color] duration-(--motion-fast) hover:border-link">
            <span className="flex flex-wrap gap-2">
              <Tag tone={r.change_type === "new" ? "plain" : "warning"}>{t.queue.types[r.change_type]}</Tag>
              <Tag>{t.kinds[r.kind]}</Tag>
            </span>
            <span className="font-medium break-words">{r.name ?? t.queue.unnamed}</span>
            <span className="text-small break-words text-muted-foreground">
              {t.queue.found(hostOf(r.source_url), formatDate(karachiToday(new Date(r.created_at))))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
