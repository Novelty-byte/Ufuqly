import { ChevronDown, ExternalLink } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { BoardForm, FindForms } from "@/components/admin/forms";
import { BackLink, cardClass, Done, linkClass, Loading, one } from "@/components/admin/ui";
import { BOARD_FIELDS } from "@/core/admin/board";
import { formatDate } from "@/core/chat/format";
import { hostOf } from "@/core/check/links";
import { karachiToday, yearOf } from "@/core/dates";
import { loadBoardFinds, loadBoards, loadChangedBoardPages, type BoardRow } from "@/lib/admin/data";
import { adminPage } from "@/lib/admin/server";
import { messages } from "@/messages/en";

const t = messages.admin;
const summaryClass = "flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden";

export default function BoardsPage({ searchParams }: PageProps<"/admin/boards">) {
  return (
    <Suspense fallback={<Loading />}>
      <Boards searchParams={searchParams} />
    </Suspense>
  );
}

async function Boards({ searchParams }: Pick<PageProps<"/admin/boards">, "searchParams">) {
  const { db } = await adminPage();
  const params = await searchParams;
  const byBoard = Map.groupBy(await loadBoards(db), (r) => r.board);
  const board = one(params.board) ?? "";
  const rows = byBoard.get(board);
  if (rows) return <Board board={board} rows={rows} done={one(params.done)} />;
  const [finds, changed] = await Promise.all([loadBoardFinds(db), loadChangedBoardPages(db)]);
  return (
    <>
      <h1 className="text-h3">{t.boards.title}</h1>
      <p className="mt-1 max-w-prose text-muted-foreground">{t.boards.text}</p>
      <Done done={one(params.done)} />
      {finds.length > 0 && (
        <section className="mt-5">
          <h2 className="text-lead font-medium">{t.boards.finds}</h2>
          <p className="max-w-prose text-small text-muted-foreground">{t.boards.findsText}</p>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {finds.map((f) => (
              <li key={f.id} className={cardClass}>
                <h3 className="font-medium">{f.boards.length === 1 ? f.boards[0] : f.label}</h3>
                <p>{t.boards.find(t.options[f.exam], f.year, formatDate(f.result_date))}</p>
                <blockquote className="mt-2 border-l-2 border-horizon pl-3 text-small break-words">{f.quote}</blockquote>
                <a href={f.source_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {t.boards.openSource(hostOf(f.source_url))}
                  <ExternalLink aria-hidden className="size-4 shrink-0" />
                </a>
                {f.boards.length > 1 && <p className="text-small text-muted-foreground">{t.boards.forBoards(f.boards)}</p>}
                <FindForms id={f.id} boards={f.boards.length} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {changed.length > 0 && (
        <section className={`${cardClass} mt-4`}>
          <h2 className="font-medium">{t.boards.changed}</h2>
          <p className="text-small text-muted-foreground">{t.boards.changedText}</p>
          <ul className="mt-1">
            {changed.map((p) => (
              <li key={p.id}>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {t.boards.changedOn(p.name, formatDate(karachiToday(new Date(p.last_changed))))}
                  <ExternalLink aria-hidden className="size-4 shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[...byBoard].map(([name, list]) => (
          <li key={name}>
            <Link href={`/admin/boards?board=${encodeURIComponent(name)}`} className="grid h-full gap-1 rounded-card border bg-card p-4 transition-[border-color] duration-(--motion-fast) hover:border-link">
              <span className="font-medium">{name}</span>
              <span className="text-small text-muted-foreground">
                {list[0].region ? `${list[0].region}. ` : ""}
                {t.boards.latest(list[0].year)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

const valuesOf = (row: Partial<BoardRow>) => Object.fromEntries(BOARD_FIELDS.map(({ name }) => [name, row[name] === null || row[name] === undefined ? "" : String(row[name])]));

function Board({ board, rows, done }: { board: string; rows: readonly BoardRow[]; done?: string }) {
  const next = { exam: rows[0].exam, year: yearOf(karachiToday()), student_group: "all", status: "date_announced" };
  return (
    <>
      <BackLink href="/admin/boards">{t.boards.back}</BackLink>
      <h1 className="mt-1 text-h3">{board}</h1>
      <Done done={done} />
      <div className="mt-4 grid max-w-3xl gap-3">
        <details className={cardClass}>
          <summary className={`${summaryClass} font-medium text-link`}>
            {t.boards.add}
            <ChevronDown aria-hidden className="size-5 shrink-0" />
          </summary>
          <BoardForm board={board} id={null} fields={BOARD_FIELDS} values={valuesOf(next)} />
        </details>
        {rows.map((r) => (
          // The key changes with the saved values, so a saved row closes and shows them.
          <details key={`${r.id}:${JSON.stringify(valuesOf(r))}`} className={cardClass}>
            <summary className={summaryClass}>
              <span className="grid gap-0.5">
                <span className="font-medium">
                  {t.options[r.exam]} {r.year}
                  {r.student_group === "all" ? "" : `, ${t.options[r.student_group]}`}
                </span>
                <span className="text-small text-muted-foreground">
                  {t.options[r.status]}. {r.result_date ? formatDate(r.result_date) : t.boards.noDate}
                </span>
              </span>
              <ChevronDown aria-hidden className="size-5 shrink-0" />
            </summary>
            <BoardForm board={board} id={r.id} fields={BOARD_FIELDS} values={valuesOf(r)} />
          </details>
        ))}
      </div>
    </>
  );
}
