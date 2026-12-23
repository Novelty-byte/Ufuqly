import { messages } from "@/messages/en";
// The reply-check cases of UFUQLY_BUILD_NOTES.md section 5. Records are made-up fixtures.
import { describe, expect, it } from "vitest";
import { keepRecordIds, lookupQuery, type ChatRecord, type ScholarshipRecord } from "./records";
import { checkReply } from "./reply-check";
import { formatRecord, templateReply, type ReplyContext } from "./reply";

const today = "2026-12-22";
const alpha: ScholarshipRecord = {
  kind: "scholarship",
  id: "fixture-1",
  name: "Fixture Alpha Scholarship",
  provider: "Fixture Foundation",
  country: "UK",
  level: "bachelors",
  coverage: { tuition: "yes", stipend: "partly" },
  deadline: "2027-03-15",
  deadlineVaries: false,
  resultRule: "provisional_ok",
  minPct: 70,
  ageMax: 22,
  groupsAllowed: null,
  fieldsOfStudy: "Engineering",
  testsNeeded: "IELTS 6.5",
  officialUrl: "https://alpha.example.org/scholarship/apply",
  freeToApply: true,
  lastChecked: "2026-12-01",
};
const beta: ScholarshipRecord = { ...alpha, id: "fixture-2", name: "Fixture Beta Grant", deadline: null, deadlineVaries: true, officialUrl: "https://beta.example.org" };

const context = (over: Partial<ReplyContext> = {}, records: ChatRecord[] = [alpha]): ReplyContext => ({
  kind: "question",
  student_message: "when is the alpha deadline",
  recent_turns: [],
  known_facts: ["Test Board", "88% in Part I", "United Kingdom"],
  understood_now: [],
  changed: [],
  refused: [],
  next_question: "Which group are you in?",
  steer_back: false,
  records: records.map((r) => formatRecord(r, today, messages)),
  result_clock: ["Your result is expected around 14 August 2027. This is an estimate from your board's past dates, not an official date."],
  app_facts: [],
  ...over,
});

const failures = (reply: string, ctx = context()) => checkReply(reply, ctx, messages).failures;

describe("reply check: passes grounded replies", () => {
  it("accepts names, dates, amounts and links from the records", () => {
    expect(failures("The Fixture Alpha Scholarship closes on 15 March 2027, which is 83 days away. It covers tuition and asks for 70% and IELTS 6.5. Details are at alpha.example.org.")).toEqual([]);
    expect(failures("Your result is expected around 14 August 2027, so you can apply before it to Fixture Alpha in the UK.")).toEqual([]);
  });
});

describe("reply check: the section 5 cases", () => {
  it("rejects a made-up link", () => {
    expect(failures("Apply at https://alpha.example.org/fast-track today.")).toContain("link");
    expect(failures("See fixture-scholarships.com for more.")).toContain("link");
  });

  it("rejects a made-up date", () => {
    expect(failures("The Fixture Alpha Scholarship closes on 15 April 2027.")).toContain("date");
    expect(failures("Applications open next week.")).toContain("relative_date");
  });

  it("rejects a made-up amount", () => {
    expect(failures("It pays a stipend of £1,200 a month.")).toEqual(expect.arrayContaining(["number", "money"]));
  });

  it("rejects a made-up name", () => {
    expect(failures("You could also try the Fixture Gamma Award.")).toContain("name");
    expect(failures("Chevening is another good option for the UK.")).toContain("name");
  });

  it("rejects a question of its own", () => {
    expect(failures("Would you like to hear about Fixture Alpha?")).toContain("question");
  });

  it("rejects asking for a phone number, CNIC or money, but allows warnings", () => {
    expect(failures("Send me your phone number and I'll remind you.")).toContain("sensitive");
    expect(failures("Share your CNIC so I can check.")).toContain("sensitive");
    expect(failures("Pay the processing fee to secure your seat.")).toContain("sensitive");
    expect(failures("Never share your CNIC with anyone who promises a scholarship.")).toEqual([]);
  });

  it("rejects promises", () => {
    expect(failures("With 88% you are guaranteed a place.")).toContain("promise");
    expect(failures("You will get the scholarship with these marks.")).toContain("promise");
  });

  it("rejects a reply that is too long", () => {
    const long = Array.from({ length: 61 }, () => "word").join(" ");
    expect(failures(long, context({ kind: "answer" }))).toContain("too_long");
    expect(failures(long, context({ kind: "question" }))).toEqual([]);
  });

  it("makes a reply to a question the records don't cover say so", () => {
    const ctx = context({ student_message: "Does Fulbright need the SAT" });
    expect(failures("Fulbright needs the SAT.", ctx)).toContain("uncovered");
    expect(failures("I don't have a record for Fulbright, so check its official website.", ctx)).toEqual([]);
  });

  it("drops record ids code didn't pass in, and keeps at most 3", () => {
    expect(keepRecordIds(["fixture-1", "made-up", "fixture-1"], [alpha])).toEqual(["fixture-1"]);
    const many = [1, 2, 3, 4].map((n) => ({ ...alpha, id: `f${n}` }));
    expect(keepRecordIds(["f1", "f2", "f3", "f4"], many)).toEqual(["f1", "f2", "f3"]);
  });

  it("rejects any date given as the deadline of a record whose deadline varies by university", () => {
    const ctx = context({}, [alpha, beta]);
    expect(ctx.records[1].deadline).toBe("varies by university");
    expect(failures("The Fixture Beta Grant deadline is 15 March 2027.", ctx)).toContain("varies_date");
    expect(failures("For Fixture Beta, each university sets its own deadline. Fixture Alpha closes on 15 March 2027.", ctx)).toEqual([]);
    expect(failures("The deadline is 15 March 2027.", context({}, [beta]))).toEqual(expect.arrayContaining(["varies_date"]));
  });

  it("looks records up by the question's own words, not common ones", () => {
    expect(lookupQuery("What is the Turkey scholarship deadline?")).toBe("turkey deadline turkiye");
  });

  it("rejects an empty reply", () => {
    expect(failures("   ")).toEqual(["empty"]);
  });
});

describe("template replies", () => {
  it("confirms facts, names the records and says when nothing covers a question", () => {
    expect(templateReply({ kind: "answer", understood: ["Test Board", "88% in Part I"], changed: [], records: [], clock: [], appFacts: false, steerBack: false }, messages)).toBe(
      "Got it: Test Board and 88% in Part I.",
    );
    expect(templateReply({ kind: "question", understood: [], changed: [{ was: "a", now: "Test Board" }], records: [alpha], clock: [], appFacts: false, steerBack: false }, messages)).toBe(
      "Updated: Test Board. Here's what I have on Fixture Alpha Scholarship. You'll find the details and official links below.",
    );
    expect(templateReply({ kind: "question", understood: [], changed: [], records: [], clock: [], appFacts: false, steerBack: false }, messages)).toMatch(/^I don't have a record/);
    expect(templateReply({ kind: "question", understood: [], changed: [], records: [], clock: [], appFacts: false, steerBack: true }, messages)).toMatch(/^Let's finish your plan first/);
  });
});

describe("the reply check in Roman Urdu", () => {
  it("refuses promises", () => {
    for (const reply of ["Aap ko yeh scholarship pakka mil jayegi.", "Fikar na karein, aap zaroor select ho jayenge.", "Aap ko scholarship mil jayegi.", "Is mein admission ki guarantee hai."]) {
      expect(failures(reply), reply).toContain("promise");
    }
  });
  it("refuses dates, amounts and links that aren't in the records", () => {
    expect(failures("Is ki aakhri date 3 April 2027 hai.")).toContain("date");
    expect(failures("Deadline julai mein hai.")).toContain("date");
    expect(failures("Kal tak apply kar dein.")).toContain("relative_date");
    expect(failures("Aap ko 5 lakh rupay milte hain.")).toContain("money");
    expect(failures("Details www.example.org par hain.")).toContain("link");
  });
  it("refuses asking for money or private details", () => {
    expect(failures("Pehle fees jama karwa dein.")).toContain("sensitive");
    expect(failures("Apna email bhej dein.")).toContain("sensitive");
  });
  it("lets an honest reply through", () => {
    for (const reply of ["Samajh gaya, aap ka group note kar liya hai.", "Ufuqly kabhi paise ya CNIC nahi mangta.", "Yeh zaroori nahi ke har student ko scholarship mil jaye."]) {
      expect(failures(reply), reply).toEqual([]);
    }
  });
});
