// The saved planner as a PDF, made on the student's own device. It is made to be shared, so it holds the items and their
// dates and nothing about the student: no marks, no budget, no email, and not their result date either.
import type { jsPDF } from "jspdf";
import { coveredList } from "@/components/plan/plan-card";
import { formatDate } from "@/core/chat/format";
import { dateText } from "@/core/compete";
import type { SavedLine, SavedPage, SavedRecord } from "@/core/saved";
import type { IsoDate } from "@/core/types";
import type { Messages } from "@/messages/en";

export type PdfItem = { name: string; lines: string[]; url: string };
export type PdfContent = { title: string; made: string; check: string; dates: { title: string; rows: { date: string; what: string; name: string }[] }; lists: { title: string; items: PdfItem[] }[]; page: (n: number, all: number) => string };

/** What goes in, in the page's own order. An item we took off our list has no name any more, so it is left out. */
export function pdfContent({ scholarships, competitions, timetable }: SavedPage, today: IsoDate, messages: Messages): PdfContent {
  const t = messages.saved;
  const card = messages.plan.card;
  const contest = messages.compete.card;

  const dateLines = ({ state, deadline, kind }: SavedRecord): string[] => {
    if (state === "varies") return [card.varies];
    if (!deadline) return [card.nextUnknown];
    return state === "closed" ? [card.lastDeadline(formatDate(deadline)), card.nextUnknown] : [`${t.what[kind === "scholarship" ? "deadline" : "register"]}: ${formatDate(deadline)}`];
  };
  const capital = (line: string) => line[0].toUpperCase() + line.slice(1); // in Roman Urdu the line starts with what is covered
  const item = (i: SavedRecord): PdfItem => {
    const full = i.coverage && coveredList({ coverage: i.coverage }, "yes", messages);
    const partly = i.coverage && coveredList({ coverage: i.coverage }, "partly", messages);
    const lines = [
      [i.by, i.country].filter(Boolean).join(", "),
      ...dateLines(i),
      i.opens && contest.opens(formatDate(i.opens)),
      i.contestDates && `${contest.dates}: ${dateText(i.contestDates)}`,
      full && capital(card.covers(full)),
      partly && capital(card.partly(partly)),
      i.entryFee && `${contest.fee}: ${i.entryFee}`,
    ];
    return { name: i.name, lines: lines.filter((line): line is string => Boolean(line)), url: i.url };
  };
  const list = (title: string, all: SavedLine[]) => ({ title, items: all.flatMap((i) => (i.state === "withdrawn" ? [] : [item(i)])) });

  return {
    title: t.pdf.title,
    made: t.pdf.made(formatDate(today)),
    check: t.pdf.check,
    dates: { title: t.pdf.dates, rows: timetable.flatMap((d) => (d.what === "result" ? [] : [{ date: formatDate(d.date), what: t.what[d.what], name: d.item.name }])) },
    lists: [list(t.scholarships, scholarships), list(t.competitions, competitions)].filter((l) => l.items.length > 0),
    page: t.pdf.page,
  };
}

// millimetres on A4, and points for the letters
const [LEFT, TOP, WIDTH, BOTTOM] = [18, 20, 174, 275];
const [INK, MUTED, LINK, LINE] = ["#0e1530", "#4d5a73", "#1a678c", "#38a1cf"];
const POINT = 25.4 / 72;
const LEADING = 1.4;

/** The site's own font: the ones built into PDF can't write "Türkiye Bursları". */
async function addFont(doc: jsPDF, weight: 400 | 600, style: "normal" | "bold") {
  const file = `funnel-sans-${weight}.ttf`;
  const answer = await fetch(`/fonts/${file}`);
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  doc.addFileToVFS(file, Array.from(new Uint8Array(await answer.arrayBuffer()), (byte) => String.fromCharCode(byte)).join(""));
  doc.addFont(file, "Funnel", style);
}

export async function savedPdf(content: PdfContent): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ format: "a4", unit: "mm", compress: true });
  await Promise.all([addFont(doc, 400, "normal"), addFont(doc, 600, "bold")]);
  doc.setProperties({ title: content.title, creator: "Ufuqly" });
  let y = TOP;

  type Style = { size?: number; bold?: boolean; color?: string; x?: number; width?: number; url?: string };
  const letters = ({ size = 10, bold, color = INK }: Style) => doc.setFont("Funnel", bold ? "bold" : "normal").setFontSize(size).setTextColor(color);
  const cut = (words: string, style: Style): string[] => letters(style).splitTextToSize(words, style.width ?? WIDTH);
  const tall = (words: string, style: Style) => cut(words, style).length * (style.size ?? 10) * POINT * LEADING;
  const room = (height: number) => {
    if (y + height <= BOTTOM) return;
    doc.addPage();
    y = TOP;
  };
  /** Writes at `from`, and gives back where the next line starts. */
  const write = (words: string, style: Style = {}, from = y): number => {
    const step = (style.size ?? 10) * POINT * LEADING;
    const x = style.x ?? LEFT;
    for (const line of cut(words, style)) {
      doc.text(line, x, from + step * 0.75);
      if (style.url) doc.link(x, from, doc.getTextWidth(line), step, { url: style.url });
      from += step;
    }
    return from;
  };
  /** `next`: how tall what follows is, so a heading never stands alone at the end of a page. */
  const heading = (words: string, next: number) => {
    room(16 + next);
    y = write(words, { size: 14, bold: true }, y + 6) + 1.5;
    doc.setDrawColor(LINE).setLineWidth(0.5).line(LEFT, y, LEFT + WIDTH, y);
    y += 3;
  };

  y = write(content.title, { size: 20, bold: true });
  y = write(content.made, { color: MUTED });
  y = write(content.check, { bold: true });

  const { rows } = content.dates;
  const name: Style = { bold: true, x: LEFT + 90, width: WIDTH - 90 };
  const rowHeight = (row: (typeof rows)[number]) => Math.max(tall(row.name, name), tall(row.what, { width: 48 })) + 1.5;
  rows.forEach((row, i) => {
    if (i === 0) heading(content.dates.title, rowHeight(row));
    room(rowHeight(row));
    write(row.date, { width: 38 });
    write(row.what, { color: MUTED, x: LEFT + 39, width: 48 });
    write(row.name, name);
    y += rowHeight(row);
  });

  for (const { title, items } of content.lists) {
    items.forEach((item, i) => {
      const parts: [string, Style][] = [[item.name, { size: 11, bold: true }], ...item.lines.map((line, n): [string, Style] => [line, { color: n === 0 ? MUTED : INK }]), [item.url, { size: 9, color: LINK, url: item.url }]];
      const height = parts.reduce((sum, part) => sum + tall(...part), 0) + 4;
      if (i === 0) heading(title, height);
      room(height); // an item is never cut in two
      for (const part of parts) y = write(...part);
      y += 4;
    });
  }

  const all = doc.getNumberOfPages();
  for (let n = 1; n <= all; n++) {
    doc.setPage(n);
    write(`Ufuqly, ufuqly.vercel.app`, { size: 8, color: MUTED, url: "https://ufuqly.vercel.app" }, 284);
    letters({ size: 8, color: MUTED }).text(content.page(n, all), LEFT + WIDTH, 284 + 8 * POINT * LEADING * 0.75, { align: "right" });
  }
  return doc.output("blob");
}
