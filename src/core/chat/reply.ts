// What call 2 is given (UFUQLY_BUILD_NOTES.md section 5, step 4), and the template replies used when
// call 2 is slow, fails, or its reply fails the check.
import type { Messages } from "@/messages/en";
import { daysBetween } from "../dates";
import { uploadDate } from "../lanes";
import type { ResultClock } from "../result-clock";
import { COVERAGE_ITEMS, type IsoDate } from "../types";
import { formatDate, formatMonth } from "./format";
import type { ChatRecord } from "./records";

export const TURN_KINDS = ["answer", "correction", "question", "off_topic", "unclear"] as const;
export type TurnKind = (typeof TURN_KINDS)[number];

export type Turn = { role: "student" | "ufuqly"; text: string };

export type FormattedRecord = Record<string, string>;

export type ReplyContext = {
  kind: TurnKind;
  student_message: string;
  recent_turns: Turn[];
  known_facts: string[];
  understood_now: string[];
  changed: { was: string; now: string }[];
  refused: { value: string; reason: string }[];
  /** Code adds this as the reply's last line; Gemini must not ask it. */
  next_question: string;
  steer_back: boolean;
  records: FormattedRecord[];
  result_clock: string[];
  app_facts: string[];
};

/** `degree`: in a Master's applicant's words. */
export function ruleText(rule: string, m: Messages, degree = false): string {
  const t = m.chat;
  const words = degree ? m.plan.degree.rules : t.rules;
  const upload = uploadDate(rule);
  if (upload) return words.uploadBy(formatDate(upload));
  return rule === "part1_ok" || rule === "provisional_ok" || rule === "final_required" ? words[rule] : t.record.notStated;
}

function deadlineText(deadline: IsoDate | null, today: IsoDate, t: Messages["chat"]): string {
  if (!deadline) return t.record.notPublished;
  const days = daysBetween(today, deadline);
  const status = days < 0 ? t.record.closed : days === 0 ? t.record.closesToday : t.record.daysLeft(days);
  return `${formatDate(deadline)} (${status})`;
}

/** A record as call 2 sees it: dates written out, rules in words, no internal codes. */
export function formatRecord(r: ChatRecord, today: IsoDate, m: Messages): FormattedRecord {
  const t = m.chat;
  const stated = (v: string | number | null) => (v === null || v === "" ? t.record.notStated : String(v));
  if (r.kind === "scholarship") {
    const coverage = COVERAGE_ITEMS.flatMap((item) => {
      const v = r.coverage[item];
      return v ? [`${t.coverage[item]}: ${t.coverageValues[v]}`] : [];
    });
    return {
      id: r.id,
      type: "scholarship",
      name: r.name,
      provider: r.provider,
      country: r.country,
      level: t.record.level[r.level],
      deadline: r.deadlineVaries ? t.record.deadlineVaries : deadlineText(r.deadline, today, t),
      result_rule: ruleText(r.resultRule, m),
      coverage: coverage.length ? coverage.join("; ") : t.record.notStated,
      minimum_marks: r.minPct === null ? t.record.notStated : `${r.minPct}%`,
      maximum_age: stated(r.ageMax),
      groups: stated(r.groupsAllowed),
      fields: stated(r.fieldsOfStudy),
      tests: stated(r.testsNeeded),
      free_to_apply: r.freeToApply === null ? t.record.notStated : r.freeToApply ? t.record.yes : t.record.no,
      official_link: r.officialUrl,
    };
  }
  return {
    id: r.id,
    type: "competition",
    name: r.name,
    tier: t.record.tier(r.tier),
    subject: stated(r.subject),
    run_by: stated(r.runBy),
    country: r.country,
    mode: r.mode in t.record.mode ? t.record.mode[r.mode as keyof typeof t.record.mode] : r.mode,
    classes: stated(r.classes),
    maximum_age: stated(r.maxAge),
    opens: r.openDate ? formatDate(r.openDate) : t.record.notStated,
    deadline: deadlineText(r.deadline, today, t),
    contest_dates: stated(r.contestDates),
    entry_fee: stated(r.entryFee),
    leads_to: stated(r.leadsTo),
    official_link: r.officialUrl,
  };
}

/** The Result Clock in sentences, for call 2 and the template reply. Empty when there is no clock. */
export function clockLines(clock: ResultClock | null, m: Messages): string[] {
  if (!clock) return [];
  const t = m.chat;
  const lines: string[] = [];
  if (clock.kind === "estimate" && clock.target) {
    const date = formatDate(clock.target.resultDate);
    if (clock.target.method === "announced") lines.push(t.clock.announced(date));
    else lines.push(t.clock.estimate(date), ...(clock.confidence ? [t.clock.confidence[clock.confidence]] : []));
  } else if (clock.kind === "student_estimate" && clock.estimateMonth) {
    lines.push((clock.hecReminder ? t.clock.degree : t.clock.student)(formatMonth(clock.estimateMonth)));
  } else if (clock.kind === "in_hand") {
    lines.push(clock.hecReminder ? t.clock.degreeInHand : t.clock.inHand);
  } else {
    return [];
  }
  if (clock.milestone) {
    const exam = clock.milestone.exam === "hssc_part1" ? t.clock.milestoneExam.hssc : t.clock.milestoneExam.aLevel;
    lines.push(t.clock.milestone(exam, formatDate(clock.milestone.resultDate)));
  }
  if (clock.papersReadyFrom && clock.papersReadyTo) lines.push(t.clock.papers(formatDate(clock.papersReadyFrom), formatDate(clock.papersReadyTo)));
  if (clock.ibccReminder) lines.push(t.clock.ibcc);
  if (clock.hecReminder) lines.push(t.clock.hec);
  return lines;
}

export type TemplateInput = {
  kind: TurnKind;
  /** Phrases for facts understood this turn that weren't known before. */
  understood: string[];
  changed: { was: string; now: string }[];
  records: readonly ChatRecord[];
  clock: string[];
  appFacts: boolean;
  steerBack: boolean;
};

/** The reply code writes itself. The next question is added after it, as always. */
export function templateReply(input: TemplateInput, m: Messages): string {
  const t = m.chat;
  const parts: string[] = [];
  if (input.changed.length) parts.push(t.templates.correction(t.list(input.changed.map((c) => c.now))));
  if (input.understood.length) parts.push(t.templates.answer(t.list(input.understood)));
  if (input.kind === "question") {
    const covered = input.records.length > 0 || input.clock.length > 0 || input.appFacts;
    if (input.records.length) parts.push(t.templates.records(t.list(input.records.map((r) => r.name))));
    if (input.clock.length) parts.push(input.clock[0]);
    if (input.appFacts) parts.push(t.templates.aboutUfuqly);
    if (input.steerBack) parts.push(t.templates.steerBack);
    else if (!covered) parts.push(t.templates.notCovered);
  } else if (input.kind === "off_topic") {
    parts.push(t.templates.offTopic);
  } else if (input.kind === "unclear") {
    parts.push(t.templates.unclear);
  }
  return parts.join(" ");
}
