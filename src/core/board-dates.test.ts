import { describe, expect, it } from "vitest";
import { BOARD_GROUPS, checkedDates, type Page } from "./board-dates";

const news: Page = {
  url: "https://propakistani.pk/2026/03/30/punjab-boards/",
  title: "Punjab Boards Announce Exam and Result Schedule 2026",
  text: "The results for 2nd year students will be announced on September 23, while 1st year results will be declared on October 22, 2026. The second annual result comes on 12 December 2026.",
};
const board: Page = { url: "https://ajkbise.net/results", title: "Results", text: "22-09-2026 | PR Result HSSC-II/Composite 1st Annual Examination 2026" };
const portal: Page = { url: "https://results-portal.example.com/quetta", title: "Result 2026", text: "Class 12 result 10 September 2026" };
const punjab = BOARD_GROUPS[0];
const kp = BOARD_GROUPS.find((g) => g.apart)!;
const one = (answer: Partial<{ exam: "class_12" | "class_11" | "both"; result_date: string; quote: string; url: string }>) =>
  checkedDates(punjab, 2026, [news, board, portal], { dates: [{ exam: "class_12", result_date: "2026-09-23", quote: "will be announced on September 23", url: news.url, ...answer }] });

describe("checkedDates", () => {
  it("keeps a date the page's own words give", () => {
    expect(one({})).toEqual([{ boards: punjab.boards, exam: "hssc_part2", result_date: "2026-09-23", quote: "will be announced on September 23", source_url: news.url }]);
    expect(one({ exam: "class_11", result_date: "2026-10-22", quote: "1st year results will be declared on October 22, 2026" })).toMatchObject([{ exam: "hssc_part1" }]);
  });

  it("reads the board's own numbers, and one date for both classes gives two rows", () => {
    expect(one({ exam: "both", result_date: "2026-09-22", quote: "22-09-2026 | PR Result HSSC-II/Composite", url: board.url }).map((f) => f.exam)).toEqual(["hssc_part2", "hssc_part1"]);
  });

  it("drops a quote that isn't on the page, or doesn't have that date in it", () => {
    expect(one({ quote: "results are on September 23, says the chairman" })).toEqual([]);
    expect(one({ result_date: "2026-09-24" })).toEqual([]);
    expect(one({ quote: "The results for 2nd year students" })).toEqual([]);
  });

  it("drops results portals, pages it wasn't given, other years, exam months and second annual exams", () => {
    expect(one({ result_date: "2026-09-10", quote: "Class 12 result 10 September 2026", url: portal.url })).toEqual([]);
    expect(one({ url: "https://propakistani.pk/other" })).toEqual([]);
    expect(one({ result_date: "2027-09-23" })).toEqual([]);
    expect(one({ result_date: "2026-03-23" })).toEqual([]);
    expect(one({ result_date: "2026-12-12", quote: "The second annual result comes on 12 December 2026" })).toEqual([]);
    expect(one({ result_date: "23 September 2026" })).toEqual([]);
  });

  it("a date is only for the boards its page names, where the boards don't announce together", () => {
    const boards = (title: string, quote: string) =>
      checkedDates(kp, 2026, [{ ...news, title, text: `${quote}. 2026` }], { dates: [{ exam: "class_12", result_date: "2026-09-21", quote, url: news.url }] }).map((f) => f.boards);
    expect(boards("KP results", "BISE Kohat will announce results on September 21")).toEqual([["BISE Kohat"]]);
    expect(boards("Mardan and D.I. Khan boards", "results come out on September 21")).toEqual([["BISE Mardan", "BISE Dera Ismail Khan"]]);
    expect(boards("KP results", "all boards of the province announce on September 21")).toEqual([kp.boards]);
    // Punjab's boards share one date, so an article about one of them is for all nine.
    expect(one({ quote: "will be announced on September 23" })[0].boards).toHaveLength(9);
  });

  it("a lookalike address isn't trusted", () => {
    const fake = { ...news, url: "https://propakistani.pk.example.com/x" };
    expect(checkedDates(punjab, 2026, [fake], { dates: [{ exam: "class_12", result_date: "2026-09-23", quote: "announced on September 23", url: fake.url }] })).toEqual([]);
  });
});

it("no board is searched for twice", () => {
  const all = BOARD_GROUPS.flatMap((g) => g.boards);
  expect(new Set(all).size).toBe(all.length);
});
