import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SavedPage, SavedRecord } from "@/core/saved";
import { messages } from "@/messages/en";
import { messages as urdu } from "@/messages/ur-roman";
import { pdfContent, savedPdf } from "./pdf";

// Test fixtures only: made-up records, with the letters that the fonts built into PDF can't write.
const item = (id: string, extra: Partial<SavedRecord> = {}): SavedRecord => ({ kind: "scholarship", id, state: "open", name: `Fixture ${id}`, by: "Fixture University", country: "Türkiye", url: `https://example.org/${id}`, deadline: "2027-02-20", opens: null, contestDates: null, coverage: { tuition: "yes", stipend: "yes", flights: "partly" }, entryFee: null, ...extra });
const turkish = item("a", { name: "Türkiye Bursları, İş Şğ Fixture" });
const contest = item("c", { kind: "competition", coverage: null, entryFee: "USD 19", contestDates: "8-28 Feb 2027" });
const page: SavedPage = {
  scholarships: [turkish, item("v", { state: "varies", deadline: null }), item("n", { state: "next_cycle", deadline: "2027-05-01" }), { kind: "scholarship", id: "gone", state: "withdrawn" }],
  competitions: [contest],
  timetable: [{ date: "2027-02-20", what: "deadline", item: turkish }, { date: "2027-02-20", what: "register", item: contest }, { date: "2027-09-23", what: "result", known: "estimate" }],
  degree: false,
};

describe("the saved planner as a PDF", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("holds names, dates, links and what each one covers or costs", () => {
    const { dates, lists, made, check } = pdfContent(page, "2026-12-26", messages);
    expect(dates.rows).toEqual([
      { date: "20 February 2027", what: "Deadline", name: turkish.name },
      { date: "20 February 2027", what: "Register by", name: contest.name },
    ]);
    expect(lists.map((l) => l.items.map((i) => i.name))).toEqual([[turkish.name, "Fixture v", "Fixture n"], [contest.name]]);
    expect(lists[0].items[0]).toEqual({ name: turkish.name, lines: ["Fixture University, Türkiye", "Deadline: 20 February 2027", "Covers tuition and living stipend", "Partly covers flights"], url: "https://example.org/a" });
    expect(lists[0].items[1].lines[1]).toBe(messages.plan.card.varies);
    expect(lists[1].items[0].lines).toEqual(["Fixture University, Türkiye", "Register by: 20 February 2027", "Dates: 8-28 Feb 2027", "Entry fee: USD 19"]);
    expect(made).toContain("26 December 2026");
    expect(check).toBe("Check the official page before you apply.");
  });

  it("starts its lines with a capital letter in Roman Urdu too", () => {
    expect(pdfContent(page, "2026-12-26", urdu).lists[0].items[0].lines[2]).toMatch(/^Tuition/);
  });

  it("says nothing about the student, not even when their result comes or what they can't make", () => {
    const all = JSON.stringify(pdfContent(page, "2026-12-26", messages));
    expect(all).not.toMatch(/September 2027|result|can't make|estimate/i);
  });

  it("makes a real file in both languages, on more than one page when there are 40 items", async () => {
    vi.stubGlobal("fetch", async (path: string) => new Response(readFileSync(`public${path}`)));
    const many = { ...page, scholarships: Array.from({ length: 40 }, (_, i) => item(`${i}`)) };
    for (const [words, saved, pages] of [[messages, page, 1], [urdu, many, 6]] as const) {
      const file = await savedPdf(pdfContent(saved, "2026-12-26", words));
      const bytes = Buffer.from(await file.arrayBuffer());
      expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
      expect(bytes.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBeGreaterThanOrEqual(pages);
      if (process.env.PDF_OUT) (await import("node:fs")).writeFileSync(`${process.env.PDF_OUT}/saved-${pages}.pdf`, bytes);
    }
  });
});
