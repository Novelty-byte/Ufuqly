import { describe, expect, it } from "vitest";
import { lookupQuery, type ScholarshipRecord } from "./records";
import { pickFromShortlist } from "./shortlist";

const TODAY = "2026-12-22";
// Test fixtures only: made-up records, not real scholarships.
const rec = (id: string, extra: Partial<ScholarshipRecord> = {}): ScholarshipRecord => ({
  kind: "scholarship",
  id,
  name: `${id} University Scholarship`,
  provider: "Fixture Foundation",
  country: "UK",
  level: "bachelors",
  coverage: { tuition: "yes" },
  deadline: "2027-03-01",
  deadlineVaries: false,
  resultRule: "provisional_ok",
  minPct: null,
  ageMax: null,
  groupsAllowed: null,
  fieldsOfStudy: null,
  testsNeeded: null,
  officialUrl: "https://alpha.example.org/",
  freeToApply: null,
  lastChecked: "2026-12-01",
  ...extra,
});
const shortlist = [
  rec("Alpha", { deadline: "2027-05-01" }),
  rec("Beta", { deadline: "2027-02-01", country: "USA", coverage: { tuition: "yes", flights: "yes" } }),
  rec("Gamma", { deadline: "2026-11-01", country: "Germany" }),
  rec("Delta", { deadline: null, deadlineVaries: true }),
];
const ask = (message: string) => pickFromShortlist(lookupQuery(message), message, shortlist, TODAY).map((r) => r.id);

describe("side questions about the student's own shortlist", () => {
  it("finds the one they name", () => {
    expect(ask("what does the Alpha scholarship cover?")).toEqual(["Alpha"]);
  });
  it("a word most of the names share finds nothing by itself", () => {
    expect(ask("which university is best?")).toEqual([]);
  });
  it("finds the ones in a country or covering something they mention", () => {
    expect(ask("anything in Germany?")).toEqual(["Gamma"]);
    expect(ask("which ones are in the UK?")).toEqual(["Alpha", "Delta"]);
    expect(ask("who pays for flights?")).toEqual(["Beta"]);
    expect(ask("can you tell us more?")).toEqual([]);
  });
  it("puts full cover before partial cover, even when its deadline is later", () => {
    const partly = ["2027-01-01", "2027-01-05", "2027-01-10"].map((deadline, i) => rec(`Partly${i + 1}`, { deadline, coverage: { flights: "partly" } }));
    const full = [rec("FullLate", { deadline: "2027-02-20", coverage: { flights: "yes" } }), rec("FullSoon", { deadline: "2027-01-26", coverage: { flights: "yes" } })];
    const message = "Which of my scholarships cover flights?";
    expect(pickFromShortlist(lookupQuery(message), message, [...partly, ...full], TODAY).map((r) => r.id)).toEqual(["FullSoon", "FullLate", "Partly1"]);
  });
  it("a passed deadline never goes before an open one, whatever it covers", () => {
    const list = [rec("Passed", { deadline: "2026-11-01", coverage: { flights: "yes" } }), rec("Open", { deadline: "2027-01-05", coverage: { flights: "partly" } })];
    expect(pickFromShortlist("flights", "who pays for flights?", list, TODAY).map((r) => r.id)).toEqual(["Open", "Passed"]);
  });
  it("answers about the plan with the next deadlines, passed ones last", () => {
    expect(ask("what is my next deadline?")).toEqual(["Beta", "Alpha", "Delta"]);
  });
  it("understands the same questions in Roman Urdu", () => {
    expect(ask("sab se pehle kis ki date hai?")).toEqual(["Beta", "Alpha", "Delta"]);
    expect(ask("aakhri tareekh kab hai?")).toEqual(["Beta", "Alpha", "Delta"]);
  });
});
