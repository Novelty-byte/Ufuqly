"use client";

import { FileDown, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { CalendarPanel } from "@/components/plan/calendar-panel";
import { savedCalendar, type SavedPage } from "@/core/saved";
import type { IsoDate } from "@/core/types";
import { download } from "@/lib/download";
import { useMessages } from "@/messages/client/context";

const actionClass =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-center font-medium transition-[background-color,scale] duration-(--motion-fast) active:scale-97";

/** What the student can take away from the saved page: all its dates in one calendar file, and all of it as a PDF. */
export function SavedActions({ page, today }: { page: SavedPage; today: IsoDate }) {
  const messages = useMessages();
  const t = messages.saved;
  const [pdf, setPdf] = useState<"idle" | "making" | "failed">("idle");
  const { result, left, ...items } = savedCalendar(page);
  const plan = {
    today,
    labels: { ...messages.calendar, name: t.calendar.name, ...(page.degree && { result: messages.plan.degree.calendar }) },
    result: result && { date: result.date, note: messages.calendar.resultNote[result.known] },
    ...items,
  };

  async function makePdf() {
    setPdf("making");
    try {
      const { pdfContent, savedPdf } = await import("@/lib/saved/pdf"); // the library is only fetched now
      download(await savedPdf(pdfContent(page, today, messages)), t.pdf.file);
      setPdf("idle");
    } catch (e) {
      console.error("pdf:", (e as Error).message);
      setPdf("failed");
    }
  }

  return (
    <div className="@container mt-5 grid gap-2 sm:flex sm:flex-wrap">
      <CalendarPanel
        plan={plan}
        more={[]}
        saved={null}
        className={actionClass}
        words={t.calendar}
        left={left.map((item) => ({ id: item.id, name: item.state === "withdrawn" ? t.withdrawn[item.kind] : item.name, why: t.calendar.why[item.state] }))}
      />
      <button type="button" disabled={pdf === "making"} onClick={makePdf} className={cn(actionClass, "bg-secondary hover:bg-foreground/12 disabled:cursor-default")}>
        {pdf === "making" ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <FileDown aria-hidden className="size-5" />}
        {pdf === "making" ? t.pdf.making : t.pdf.button}
      </button>
      <p role="alert" className="text-small text-destructive empty:hidden sm:basis-full">
        {pdf === "failed" && t.pdf.failed}
      </p>
    </div>
  );
}
