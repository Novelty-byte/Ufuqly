// The GradBuddy Plan API as pure code: what we send for a student, and what we keep of the answer
// (docs/gradbuddy.md). The calls and their caches are in src/lib/gradbuddy.
import { z } from "zod";
import type { FieldKey } from "./requirements";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
/** 101111 → "$101,111". */
export const usd = (amount: number): string => dollars.format(amount);

// ---------- The college and its majors ----------

const listedMajor = z.object({
  cip_code: z.string(),
  name: z.string(),
  at_school: z.boolean().default(false),
  pay: z.object({ amount: z.number(), basis: z.object({ source: z.string() }) }).optional(),
});
export type ListedMajor = z.infer<typeof listedMajor>;

/** What we keep of `GET /v1/colleges/{unit_id}`. */
export const collegeSchema = z
  .object({ name: z.string(), state: z.string(), majors: z.object({ bachelors: z.array(listedMajor).min(1) }) })
  .transform(({ name, state, majors }) => {
    // The list is the national one; `at_school` marks the majors this college reports. Only those are its own.
    const own = majors.bachelors.filter((m) => m.at_school);
    return { name, state, majors: own.length ? own : majors.bachelors };
  });
export type College = z.infer<typeof collegeSchema>;

/** CIP codes for each of the chat's fields, closest first. Medicine and law are graduate degrees in the US. */
const FIELD_CIPS: Record<FieldKey, readonly string[]> = {
  engineering: ["14.01", "14.19", "14.10", "14.08", "14."],
  computer_science: ["11.07", "11.01", "11."],
  medicine: ["26.01", "26.", "51."],
  natural_sciences: ["26.01", "40.08", "40.05", "27.01", "40.", "26.", "27."],
  business: ["52.02", "52.01", "52.", "45.06"],
  economics: ["45.06", "52.06"],
  law: ["22.00", "22.", "45.10"],
  social_sciences: ["45.01", "45.10", "45.11", "42.", "45."],
  humanities_arts: ["24.01", "23.01", "54.01", "50.", "38."],
  architecture_design: ["04.02", "50.04", "04."],
};
/** Broad majors most colleges have, for a student with no field or a college without theirs. */
const FALLBACK_CIPS = ["24.01", "45.06", "26.01"];

/** The first of the student's fields that the college's list has, else a broad major from the same list. */
export function matchMajor(majors: readonly ListedMajor[], fields: readonly FieldKey[]): { major: ListedMajor; matched: boolean } {
  const find = (prefixes: readonly string[]) => {
    for (const prefix of prefixes) {
      const major = majors.find((m) => m.cip_code.startsWith(prefix));
      if (major) return major;
    }
  };
  for (const field of fields) {
    const major = find(FIELD_CIPS[field]);
    if (major) return { major, matched: true };
  }
  return { major: find(FALLBACK_CIPS) ?? majors[0], matched: false };
}

// ---------- The request ----------

/** A Pakistani student pays out-of-state tuition, so the home state is never the college's own. */
export const homeState = (collegeState: string) => (collegeState.toUpperCase() === "CA" ? "NY" : "CA");

/** Dollars a year for "If you work on campus", an example amount. */
export const CAMPUS_JOB = 3000;

export function planRequest({ unitid, major, collegeState, campusJob, partner }: { unitid: string; major: string; collegeState: string; campusJob: boolean; partner?: string }) {
  return {
    person: {
      college: unitid,
      major,
      state: homeState(collegeState),
      degree_type: "bachelors",
      family_income: 0, // only feeds the US grant estimate, which `scholarships` replaces
      // Pakistani students can't get US federal loans, and rarely a private one without a US cosigner.
      show_federal_loans: false,
      subsidized_loan_eligible: false,
      show_private_loans: false,
      scholarships: [], // no record gives an amount in dollars, so the gap is before any aid
      ...(campusJob ? { student_employment_contribution: CAMPUS_JOB } : {}),
    },
    ...(partner ? { partner } : {}),
  };
}

// ---------- The answer ----------

const gapSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("years"), total: z.number(), years: z.array(z.object({ year: z.number(), amount: z.number() })) }),
  z.object({ kind: z.literal("monthly"), budget: z.number(), need: z.number(), gap: z.number() }),
]);
export type Gap = z.infer<typeof gapSchema>;

const answerSchema = z.object({
  explanation: z.object({
    kind: z.enum(["plan", "no-loans", "no-plan"]),
    title: z.string(),
    lead: z.string(),
    gap: gapSchema.optional(),
    fixes: z.array(z.object({ key: z.string(), title: z.string(), body: z.string(), amount: z.string().optional() })).default([]),
  }),
  person: z.object({
    tuition: z.number(),
    room_and_board: z.number(),
    other_expenses: z.number(),
    scholarships: z.array(z.object({ name: z.string(), amount: z.number() })),
    student_employment_contribution: z.number(),
  }),
  link: z.object({ url: z.string().regex(/^https:\/\//), note: z.string() }),
});

/** Whose pay the figure is: this college's graduates in the major, or everyone's in it. */
const payScope = (source: string) =>
  source === "national_major" ? ("national" as const) : source.startsWith("school_") && source !== "school_all_majors" ? ("college" as const) : null;

/** What the card shows, and what `gradbuddy_cache` keeps. */
export const costSchema = z.object({
  college: z.string(),
  major: z.object({ name: z.string(), matched: z.boolean() }),
  title: z.string(),
  lead: z.string(),
  gap: gapSchema.nullable(),
  fixes: z.array(z.object({ key: z.string(), title: z.string(), body: z.string(), amount: z.string().optional() })),
  costs: z.object({ tuition: z.number(), room: z.number(), other: z.number() }),
  aid: z.number(),
  job: z.number(),
  pay: z.object({ amount: z.number(), scope: z.enum(["college", "national"]) }).nullable(),
  link: z.object({ url: z.string(), note: z.string() }),
});
export type CollegeCost = z.infer<typeof costSchema>;

/** A year at the college before any aid. */
export const yearCost = ({ costs }: Pick<CollegeCost, "costs">): number => costs.tuition + costs.room + costs.other;

export function toCost(answer: unknown, college: string, { major, matched }: ReturnType<typeof matchMajor>): CollegeCost {
  const { explanation, person, link } = answerSchema.parse(answer);
  const scope = major.pay ? payScope(major.pay.basis.source) : null;
  return {
    college,
    major: { name: major.name, matched },
    title: explanation.title,
    lead: explanation.lead,
    gap: explanation.gap ?? null,
    fixes: explanation.fixes.filter((fix) => fix.key !== "private"), // GradBuddy suggests it even with private loans off
    costs: { tuition: person.tuition, room: person.room_and_board, other: person.other_expenses },
    aid: person.scholarships.reduce((sum, row) => sum + row.amount, 0),
    job: person.student_employment_contribution,
    pay: major.pay && scope ? { amount: major.pay.amount, scope } : null,
    link,
  };
}
