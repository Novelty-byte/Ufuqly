import { ArrowUpRight } from "lucide-react";
import { karachiToday } from "@/core/dates";
import { formatDate } from "@/core/chat/format";
import type { ChatRecord } from "@/core/chat/records";
import { formatRecord } from "@/core/chat/reply";
import { COVERAGE_ITEMS, type CoverageValue } from "@/core/types";
import { useMessages } from "@/messages/client/context";


/** The app's own card for a verified record. Gemini only names the record; it never writes the card. */
export function RecordCard({ record }: { record: ChatRecord }) {
  const messages = useMessages();
  const t = messages.chat;
  const words = formatRecord(record, karachiToday(), messages);
  const covered = (value: CoverageValue) =>
    record.kind === "scholarship" ? COVERAGE_ITEMS.filter((item) => record.coverage[item] === value).map((item) => t.coverage[item]) : [];
  const rows: [string, string][] = [];
  if (covered("yes").length) rows.push([t.card.covers, t.list(covered("yes"))]);
  if (covered("partly").length) rows.push([t.card.partlyCovers, t.list(covered("partly"))]);
  if (record.kind === "competition" && record.classes) rows.push([t.card.eligible, record.classes]);
  rows.push([t.card.deadline, record.kind === "scholarship" && record.deadlineVaries ? t.card.varies : words.deadline]);

  return (
    <article className="rounded-card border bg-card p-4 text-small">
      <p className="text-label text-horizon">{record.kind === "scholarship" ? t.card.scholarship : `${t.card.competition}, ${words.tier}`}</p>
      <h3 className="mt-1 font-sans text-body leading-snug font-medium text-balance">{record.name}</h3>
      <p className="text-muted-foreground">{[record.kind === "scholarship" ? record.provider : record.runBy, record.country].filter(Boolean).join(", ")}</p>
      <dl className="mt-3 space-y-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-label text-muted-foreground">{label}</dt>
            <dd className="first-letter:uppercase">{value}</dd>
          </div>
        ))}
      </dl>
      {record.kind === "scholarship" && words.result_rule !== t.record.notStated && <p className="mt-2">{words.result_rule}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3">
        <a
          href={record.officialUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group/link inline-flex min-h-11 items-center gap-1 font-medium text-link underline decoration-link/40 hover:decoration-link"
        >
          {t.card.link}
          <ArrowUpRight aria-hidden className="size-4 transition-transform group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5" />
        </a>
        <p className="text-label font-normal text-muted-foreground">{t.card.checked(formatDate(record.lastChecked))}</p>
      </div>
    </article>
  );
}
