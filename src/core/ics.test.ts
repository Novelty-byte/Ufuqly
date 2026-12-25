import { describe, expect, it } from "vitest";
import { messages } from "@/messages/en";
import { buildIcs, calendarEvents, foldLine, pickCalendar, type CalendarInput } from "./ics";

// Test fixtures only: made-up records.
const input: CalendarInput = {
  today: "2026-12-22",
  now: new Date("2026-12-22T10:00:00Z"),
  labels: messages.calendar,
  result: { date: "2027-07-31", note: messages.calendar.resultNote.estimate },
  scholarships: [
    { id: "open", name: "Open Fixture", deadline: "2027-02-20", deadline_varies: false, placement: "apply_now_send_later", uploadBy: null, official_url: "https://example.org/open" },
    { id: "upload", name: "Upload Fixture", deadline: "2027-03-01", deadline_varies: false, placement: "apply_now_upload_by", uploadBy: "2027-08-31", official_url: null },
    { id: "varies", name: "Varies Fixture", deadline: null, deadline_varies: true, placement: "deadline_varies", uploadBy: null, official_url: null },
    { id: "passed", name: "Passed Fixture", deadline: "2026-12-01", deadline_varies: false, placement: "next_cycle", uploadBy: null, official_url: null },
    { id: "late", name: "Next Cycle Fixture", deadline: "2027-05-01", deadline_varies: false, placement: "next_cycle", uploadBy: null, official_url: null },
  ],
  competitions: [
    { id: "c1", name: "Contest Fixture", deadline: "2027-01-15", official_url: null },
    { id: "c2", name: "Old Contest Fixture", deadline: "2026-11-01", official_url: null },
  ],
};

describe(".ics calendar", () => {
  it("includes the result date, apply-lane deadlines, upload dates and competition deadlines, in date order", () => {
    expect(calendarEvents(input).map((e) => `${e.date} ${e.uid}`)).toEqual([
      "2027-01-15 competition-c1",
      "2027-02-20 scholarship-open",
      "2027-03-01 scholarship-upload",
      "2027-07-31 result",
      "2027-08-31 upload-upload",
    ]);
  });

  it("holds only what the student chose, with every date of it", () => {
    const uids = (picked: (key: string) => boolean) => calendarEvents(pickCalendar(input, picked)).map((e) => e.uid);
    expect(uids((key) => key === "upload")).toEqual(["scholarship-upload", "upload-upload"]);
    expect(uids((key) => key !== "result" && key !== "open")).toEqual(["competition-c1", "scholarship-upload", "upload-upload"]);
    expect(uids(() => false)).toEqual([]);
  });

  it("leaves out deadline_varies records, Next cycle records and passed deadlines", () => {
    const ics = buildIcs(input);
    expect(ics).not.toContain("Varies Fixture");
    expect(ics).not.toContain("Passed Fixture");
    expect(ics).not.toContain("Next Cycle Fixture");
    expect(ics).not.toContain("Old Contest Fixture");
  });

  it("gives each deadline alerts 30, 7 and 1 days before, and the result date none", () => {
    const ics = buildIcs(input);
    const open = ics.slice(ics.indexOf("UID:scholarship-open"), ics.indexOf("END:VEVENT", ics.indexOf("UID:scholarship-open")));
    expect(open.match(/TRIGGER:-P\d+D/g)).toEqual(["TRIGGER:-P30D", "TRIGGER:-P7D", "TRIGGER:-P1D"]);
    const result = ics.slice(ics.indexOf("UID:result"), ics.indexOf("END:VEVENT", ics.indexOf("UID:result")));
    expect(result).not.toContain("VALARM");
  });

  it("writes valid all-day events with CRLF line ends", () => {
    const ics = buildIcs(input);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270220\r\nDTEND;VALUE=DATE:20270221");
    expect(ics).toContain("DTSTAMP:20261222T100000Z");
    expect(ics.split("\r\n").every((l) => !l.includes("\n"))).toBe(true);
  });

  it("escapes commas and semicolons, and folds long lines at 75 octets without breaking characters", () => {
    const ics = buildIcs({ ...input, scholarships: [{ ...input.scholarships[0], name: "Türkiye Bursları; Fixture, with a long name that runs past the line limit" }] });
    expect(ics).toContain("Türkiye Bursları\\; Fixture\\, with");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const folded = foldLine("SUMMARY:" + "ü".repeat(60));
    expect(folded.split("\r\n ").join("")).toBe("SUMMARY:" + "ü".repeat(60));
  });
});
