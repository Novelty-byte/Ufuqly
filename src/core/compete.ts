// /compete: contests that fit the student first (class, age, group and fields), with filters, a page at a time
// (UFUQLY_BUILD_NOTES.md section 1), and the NSTC route to the olympiads.
import type { Messages } from "@/messages/en";
import { formatDate } from "./chat/format";
import type { CompetitionRecord } from "./chat/records";
import { yearOf } from "./dates";
import type { FieldKey } from "./requirements";
import type { IsoDate, Stage, StudentGroup } from "./types";

export const TIERS = ["S", "A", "B", "C"] as const;
export type Tier = (typeof TIERS)[number];
export const CLASSES = [9, 10, 11, 12] as const;
export type SchoolClass = (typeof CLASSES)[number];
export const PAGE_SIZE = 8;

/** The student as the list needs them, from the saved profile. */
export const studentOf = (p: { stage: Stage; birth_year: number | null; student_group: StudentGroup | null; fields: FieldKey[] }): CompetitionStudent => ({ stage: p.stage, birthYear: p.birth_year, group: p.student_group, fields: p.fields });

/** The chat asks for the class; a student who has finished picks one here, or sees every contest. */
export const classOf = (stage: Stage | null | undefined): SchoolClass | null => (stage === "class_11" ? 11 : stage === "class_12" ? 12 : null);

/** Some contest dates are one day ("2026-02-15"), others are words. */
export const dateText = (dates: string | null): string => (dates && /^\d{4}-\d{2}-\d{2}$/.test(dates) ? formatDate(dates) : (dates ?? ""));

/** "Class 9-11, up to age 19", without an age the text already gives ("Ages 13-18"). */
export const whoText = ({ classes, maxAge }: Pick<CompetitionRecord, "classes" | "maxAge">, messages: Messages): string =>
  [classes, maxAge && !classes?.includes(String(maxAge)) && messages.compete.card.maxAge(maxAge)].filter(Boolean).join(", ");

/** What the list needs from the profile. The board isn't here: no contest takes only some boards. */
export type CompetitionStudent = { stage: Stage; birthYear: number | null; group: StudentGroup | null; fields: readonly FieldKey[] };

/** `you`: open, and about the student's group or fields. `other`: for other classes or ages. */
export type CompetitionGroup = "you" | "open" | "closed" | "other";
/** `fits`: the student's group and fields the contest is about. */
export type CompetitionItem = CompetitionRecord & { group: CompetitionGroup; fits: (StudentGroup | FieldKey)[] };
export type CompetitionPage = { items: CompetitionItem[]; total: number; more: boolean };

/** Text that names classes decides by them ("Class 9-12"); ages, "All" and "Pre-college" all include Class 9 to 12. */
export function forClass(classes: string | null, schoolClass: SchoolClass): boolean {
  const range = /\bclass(?:es)? (\d+)\s*(?:-|–|to)\s*(\d+)/i.exec(classes ?? "");
  return range ? schoolClass >= Number(range[1]) && schoolClass <= Number(range[2]) : classes !== null;
}

/** After Class 12: contests that go by age, take everyone or name university students. */
const afterSchool = (classes: string | null): boolean => /\buniversity students\b/i.test(classes ?? "") || (/\bages?\b|^all$/i.test(classes ?? "") && !/\bclass|\bschool students\b/i.test(classes ?? ""));

/** Only the birth year is known, so an age limit rules a student out only when they can't meet it. */
export function ageFits(classes: string | null, maxAge: number | null, deadline: IsoDate, birthYear: number | null): boolean {
  if (birthYear === null) return true;
  const oldest = yearOf(deadline) - birthYear;
  const range = /\bages? (\d+)\s*(?:-|–|to)\s*(\d+)/i.exec(classes ?? "");
  return oldest - 1 <= Math.min(maxAge ?? Infinity, range ? Number(range[2]) : Infinity) && !(range && oldest < Number(range[1]));
}

export const isHackathon = (c: Pick<CompetitionRecord, "name" | "subject">): boolean => /\bhack/i.test(`${c.name} ${c.subject ?? ""}`) || /hacks?\b/i.test(c.name);

const TOPICS = {
  maths: /\bmath/i,
  physics: /\bphysic|\bastro/i,
  chemistry: /\bchemi/i,
  biology: /\bbiolog|\bbiotech|\bgenetic|\bgenom|\bneuro|\bhealth|\bmedic|\bcancer|\boncolog|\bdisease/i,
  science: /(?<!(computer|data|social|political) )\bsciences?\b(?! communication)|\bscientific\b|\bSTEM\b/i,
  computing: /\bcomput|\binformatic|\brobot|\bdata science|\bapp\b|\bapps\b|\bsoftware|\btechnology|\bcoding|\bhack|\bAI\b/i,
  engineering: /\bengineer|\brobot|\bhardware|\bSTEM\b/i,
  business: /\bbusiness|\bentrepreneur|\binvest|\bfinanc|\bfintech|\beconomic/i,
  writing: /\bessay|\bwriting|\benglish|\bliterature|\bphilosophy|\bhistory/i,
  debate: /\bdebate|\bmodel united|\bpublic policy|\bpublic speaking|\bpolitic|\blaw\b/i,
  arts: /\barts?\b|\bphotograph|\bfilm|\bdesign|\bmusic/i,
  environment: /\benvironment|\bconservation|\bsustainab/i,
} as const;
type Topic = keyof typeof TOPICS;

/** The contest subjects each group studies and each field starts from. */
const ABOUT: Record<StudentGroup | FieldKey, readonly Topic[]> = {
  pre_medical: ["biology", "chemistry", "physics", "science"],
  pre_engineering: ["maths", "physics", "chemistry", "engineering", "science"],
  ics: ["computing", "maths", "physics"],
  commerce: ["business"],
  humanities: ["writing", "debate", "arts"],
  general_science: ["maths", "computing", "science"],
  engineering: ["engineering", "maths", "physics"],
  computer_science: ["computing"],
  medicine: ["biology", "chemistry", "science"],
  natural_sciences: ["maths", "physics", "chemistry", "biology", "science", "environment"],
  business: ["business"],
  economics: ["business"],
  law: ["debate", "writing"],
  social_sciences: ["debate", "writing", "environment"],
  humanities_arts: ["arts", "writing", "debate"],
  architecture_design: ["arts", "engineering"],
};

/** Any hackathon is for these: the building is the subject. The others get the ones with a theme of their own. */
const BUILDERS: ReadonlySet<StudentGroup | FieldKey> = new Set(["pre_engineering", "ics", "general_science", "engineering", "computer_science"]);
const themesOf = (key: StudentGroup | FieldKey): readonly Topic[] => (key === "pre_medical" || key === "medicine" ? ["biology"] : ABOUT[key]);

type Contest = Pick<CompetitionRecord, "name" | "subject">;

/** Which of the student's group and fields the contest is about. */
export function fitsOf(c: Contest, { group, fields }: Pick<CompetitionStudent, "group" | "fields">): (StudentGroup | FieldKey)[] {
  const hackathon = isHackathon(c);
  const about = (topics: readonly Topic[]) => topics.some((topic) => TOPICS[topic].test(c.subject ?? ""));
  return [...(group ? [group] : []), ...fields].filter((key) => (hackathon ? BUILDERS.has(key) || about(themesOf(key)) : about(ABOUT[key])));
}

/** What the student wants to study counts more than the group they are in. */
export const fitScore = (fits: readonly (StudentGroup | FieldKey)[], group: StudentGroup | null): number => (fits.some((f) => f !== group) ? 2 : 0) + (fits.some((f) => f === group) ? 1 : 0);

/** By class and age. Without a student it goes by the class alone, and without a class everyone may see it. */
function eligible(c: Pick<CompetitionRecord, "classes" | "maxAge" | "deadline">, schoolClass: SchoolClass | null, student: CompetitionStudent | null): boolean {
  return (schoolClass ? forClass(c.classes, schoolClass) : !student || afterSchool(c.classes)) && (!student || ageFits(c.classes, c.maxAge, c.deadline, student.birthYear));
}

export type CompetitionFilter = { tier: Tier | null; schoolClass: SchoolClass | null; hackathons?: boolean; page: number; student?: CompetitionStudent | null };

export function competitionPage(all: readonly CompetitionRecord[], filter: CompetitionFilter, today: IsoDate): CompetitionPage {
  const { tier, schoolClass, hackathons, page } = filter;
  // Someone who picks another class isn't looking for themselves, so the profile doesn't count then.
  const student = filter.student && classOf(filter.student.stage) === schoolClass ? filter.student : null;
  const order: CompetitionGroup[] = ["you", "open", "closed", "other"];
  const rank = (t: string) => (TIERS as readonly string[]).indexOf(t);
  const score = (c: CompetitionItem) => fitScore(c.fits, student?.group ?? null);
  const items = all
    .filter((c) => (tier === null || c.tier === tier) && (!hackathons || isHackathon(c)))
    .map((c): CompetitionItem => {
      const fits = student ? fitsOf(c, student) : [];
      return { ...c, fits, group: !eligible(c, schoolClass, student) ? "other" : c.deadline < today ? "closed" : fits.length ? "you" : "open" };
    })
    // A student's own list has only what they can enter, and of the hackathons only those about their subjects.
    .filter((c) => !student || (c.group !== "other" && (c.fits.length > 0 || !isHackathon(c))))
    .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || score(b) - score(a) || rank(a.tier) - rank(b.tier) || a.deadline.localeCompare(b.deadline) || a.name.localeCompare(b.name));
  const end = (page + 1) * PAGE_SIZE;
  return { items: items.slice(page * PAGE_SIZE, end), total: items.length, more: items.length > end };
}

export type NstcRoute = { test: CompetitionRecord; olympiads: { subject: string; short: string }[] };

/** The four NSTC records as one route: one test, then a Pakistan team for each subject's olympiad. A student sees it only if they can take the test and study one of its subjects. */
export function nstcRoute(all: readonly CompetitionRecord[], student: CompetitionStudent | null = null): NstcRoute | null {
  const rows = all.filter((c) => /^NSTC\b/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name));
  if (student && !rows.some((c) => eligible(c, classOf(student.stage), student) && fitsOf(c, student).length > 0)) return null;
  const olympiads = rows.flatMap((c) => {
    const short = /\bfor (I\w+)$/.exec(c.leadsTo ?? "")?.[1];
    return c.subject && short ? [{ subject: c.subject, short }] : [];
  });
  return olympiads.length > 0 ? { test: rows[0], olympiads } : null;
}
