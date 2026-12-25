"use client";

import { useEffect, useState } from "react";
import { Link } from "@/components/flight/link";
import { HoldingPage } from "@/components/holding-page";
import { savedOrder, type SavedLine, type SavedPage } from "@/core/saved";
import type { IsoDate } from "@/core/types";
import { useMessages } from "@/messages/client/context";
import { SavedActions } from "./actions";
import { SavedRow } from "./saved-row";
import { Timetable } from "./timetable";

/** Everything the student saved: the timetable first, then the two lists. */
export function SavedView({ page, today }: { page: SavedPage; today: IsoDate }) {
  const messages = useMessages();
  const t = messages.saved;
  // The rows whose button was pressed on this visit. A removed one leaves the server's list, but stays here for its Undo.
  const [pressed, setPressed] = useState<SavedLine[]>([]);
  useEffect(() => () => setPressed([]), []); // the visit is over: Next keeps the page, out of sight

  const lists = (["scholarships", "competitions"] as const).flatMap((list) => {
    const saved = page[list];
    const removed = pressed.filter((p) => `${p.kind}s` === list && !saved.some((s) => s.id === p.id));
    return saved.length + removed.length > 0 ? [{ list, count: saved.length, rows: [...saved, ...removed].sort(savedOrder), removed }] : [];
  });

  if (lists.length === 0) {
    return (
      <HoldingPage title={t.title} text={t.empty}>
        <p className="flex flex-wrap gap-x-6">
          {[
            ["/plan", messages.nav.plan],
            ["/compete", messages.nav.compete],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="inline-flex min-h-11 items-center font-medium text-link underline decoration-link/40 hover:decoration-link">
              {label}
            </Link>
          ))}
        </p>
      </HoldingPage>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <h1 className="text-h2">{t.title}</h1>
      {page.scholarships.length + page.competitions.length > 0 && <SavedActions page={page} today={today} />}
      <div className="mt-7 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <Timetable page={page} today={today} />
        <div className="space-y-12">
          {lists.map(({ list, count, rows, removed }) => (
            <section key={list} aria-labelledby={list}>
              <h2 id={list} className="flex items-baseline gap-2 text-h3">
                {t[list]}
                <span className="font-mono text-small tracking-normal text-muted-foreground">{count}</span>
              </h2>
              <ul className="mt-4 divide-y rounded-card border bg-card">
                {rows.map((item) => (
                  <SavedRow key={item.id} item={item} saved={!removed.includes(item)} today={today} onPress={() => setPressed((all) => (all.some((p) => p.id === item.id) ? all : [...all, item]))} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
