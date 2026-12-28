// The chat's six modules and the next-question picker (UFUQLY_BUILD_NOTES.md section 5, step 1, and the
// plan doc's module table). The modules are code's checklist of facts still needed, not screens: the
// student can answer anything at any time, and code always picks the next question, so the flow can't
// break or wander.
import type { Messages } from "@/messages/en";
import { yearOf } from "../dates";
import { isALevelBoard, type ResultClock, type ResultClockKind } from "../result-clock";
import { STUDENT_GROUPS, type IsoDate } from "../types";
import { POPULAR_COUNTRIES, countryName } from "./countries";
import {
  BUDGET_BAND_IDS,
  CHAT_STAGES,
  FACT_IDS,
  FIELD_KEYS,
  MAX_COUNTRIES,
  OTHER_BOARD,
  RESULT_MONTHS_AHEAD,
  asksCitizenship,
  checkFacts,
  describeFact,
  isBudgetBand,
  isGroup,
  isStage,
  requiredBasis,
  type FactId,
  type Facts,
  type RawFacts,
  type Refusal,
} from "./facts";
import { formatShortMonth } from "./format";
import { introQuestion, planQuestion } from "./intro";
import { MODULES } from "./steps";

/** "plan": the plan is built from these facts, so nothing is asked until the student changes one. */
export type QuestionId = (typeof MODULES)[number]["questions"][number] | "plan";
export const QUESTION_IDS = [...MODULES.flatMap((m) => [...m.questions]), "plan"] as QuestionId[];

/** The question that asks each fact. */
export const QUESTION_FOR: Record<FactId, QuestionId> = {
  birthYear: "birthYear",
  isPakistani: "citizenship",
  board: "board",
  group: "group",
  stage: "stage",
  resultMonth: "resultMonth",
  marks: "marks",
  cgpa: "cgpa",
  countries: "countries",
  fields: "fields",
  budget: "budget",
  english: "english",
  sat: "sat",
};

export type FlowContext = {
  /** Messages the student has sent so far: the open first question is answered by the first one. */
  turns: number;
  /** The Result Clock's kind for the student's board and stage; "needs_month" means that only the student can say when. */
  clockKind: ResultClockKind | null;
  /** From October, a Class 12 student may wait for this year's result or for next year's: when the board's next one comes. */
  nextResult?: IsoDate;
};

/** What the questions need from the Result Clock. */
export const flowClock = (clock: ResultClock | null): Pick<FlowContext, "clockKind" | "nextResult"> =>
  clock?.asksWhichYear ? { clockKind: "needs_month", nextResult: clock.target?.resultDate } : { clockKind: clock?.kind ?? null };

/** Does this question apply to this student? */
export function needed(q: QuestionId, facts: Facts, ctx: FlowContext): boolean {
  const masters = facts.stage === "bachelors";
  switch (q) {
    case "intro":
      return ctx.turns === 0;
    case "board":
    case "group":
    case "marks":
      return !masters;
    case "cgpa":
      return masters;
    case "citizenship":
      return !masters && asksCitizenship(facts.board);
    case "resultMonth":
      if (masters) return true;
      // "student_estimate": they have said it, so the summary shows it and it is saved
      return facts.stage !== undefined && facts.stage !== "finished" && (facts.board === OTHER_BOARD || ctx.clockKind === "needs_month" || ctx.clockKind === "student_estimate");
    case "sat":
      // The SAT matters for US colleges only.
      return facts.countries !== undefined && (facts.countries.length === 0 || facts.countries.includes("US"));
    default:
      return true;
  }
}

/** Marks count once they fit the stage and board (Part I % for Class 12, grades for A-levels). */
export function marksDone(facts: Facts): boolean {
  const m = facts.marks;
  if (!m) return false;
  if (m.unknown) return true;
  const basis = requiredBasis(facts);
  if (basis === null) return false;
  if (basis === "grades" || facts.board === OTHER_BOARD) return m.pct !== null || m.grades !== null;
  return m.pct !== null && m.grades === null && (m.basis === null || m.basis === basis);
}

function answered(q: QuestionId, facts: Facts): boolean {
  switch (q) {
    case "intro":
    case "summary":
    case "plan":
      return false;
    case "birthYear":
      return facts.birthYear !== undefined;
    case "citizenship":
      return facts.isPakistani !== undefined;
    case "marks":
      return marksDone(facts);
    case "resultMonth":
      return facts.stage === "bachelors" ? facts.resultMonth !== undefined : typeof facts.resultMonth === "string";
    default:
      return facts[q] !== undefined;
  }
}

/** The first question still needed, module by module. A fact the student tapped to fix comes first. */
export function nextQuestion(facts: Facts, ctx: FlowContext, focus: FactId | null = null): QuestionId {
  if (focus) return QUESTION_FOR[focus];
  for (const step of MODULES) {
    for (const q of step.questions) {
      if (needed(q, facts, ctx) && !answered(q, facts)) return q;
    }
  }
  return "summary";
}

/** On the board question: someone at university has no board, so this answers the stage instead. */
const AT_UNIVERSITY = "at_university";

export type Chip = { value: string; label: string; group?: string };
export type QuestionView = { id: QuestionId; text: string; chips: Chip[]; multi: boolean; max?: number };
export type BoardOption = { name: string; region: string };
/** The questions about a test, which a student can answer with "yes" before giving the score. */
export type TestQuestion = "english" | "sat";
export type ViewContext = FlowContext & { boards: readonly BoardOption[]; today: IsoDate; messages: Messages; /** They said yes to this test, so its score is asked. */ taken?: TestQuestion };

function months(today: IsoDate): string[] {
  const start = yearOf(today) * 12 + Number(today.slice(5, 7)) - 1;
  return Array.from({ length: RESULT_MONTHS_AHEAD + 1 }, (_, i) => {
    const index = start + i;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  });
}

function marksText(facts: Facts, t: Messages["chat"]): string {
  const basis = requiredBasis(facts);
  if (basis === "grades") {
    return facts.stage === "class_11" ? t.questions.marks.gradesClass11 : facts.stage === "class_12" ? t.questions.marks.gradesClass12 : t.questions.marks.gradesFinished;
  }
  if (facts.board === OTHER_BOARD) return t.questions.marks.other;
  return t.questions.marks[basis ?? "part1"];
}

/** The question's words and its tap chips. Chips are always shown beside the text box. */
export function questionView(q: QuestionId, facts: Facts, ctx: ViewContext): QuestionView {
  const aLevel = isALevelBoard(facts.board ?? null);
  const masters = facts.stage === "bachelors";
  const t = ctx.messages.chat;
  const view = (text: string, chips: Chip[], extra: Partial<QuestionView> = {}): QuestionView => ({ id: q, text, chips, multi: false, ...extra });
  switch (q) {
    case "intro":
      return introQuestion(ctx.messages);
    case "plan":
      return planQuestion(ctx.messages);
    case "birthYear": {
      const y = yearOf(ctx.today);
      const years = [19, 18, 17, 16, 15].map((age) => String(y - age));
      return view(t.questions.birthYear, [...years.map((v) => ({ value: v, label: v })), { value: "prefer_not", label: t.chips.preferNot }]);
    }
    case "citizenship":
      return view(t.questions.citizenship, [
        { value: "yes", label: t.chips.yes },
        { value: "no", label: t.chips.no },
      ]);
    case "board":
      return view(t.questions.board, [
        { value: AT_UNIVERSITY, label: t.stages.bachelors },
        ...ctx.boards.map((b) => ({ value: b.name, label: b.name, group: b.region })),
        { value: OTHER_BOARD, label: t.chips.otherBoard },
      ]);
    case "group":
      return view(aLevel ? t.questions.groupALevel : t.questions.group, STUDENT_GROUPS.map((g) => ({ value: g, label: t.groups[g] })));
    case "stage":
      return view(t.questions.stage, CHAT_STAGES.map((s) => ({ value: s, label: (aLevel ? t.stagesALevel : t.stages)[s] })));
    case "resultMonth":
      if (ctx.nextResult) {
        const next = yearOf(ctx.nextResult);
        return view(t.questions.lateResult, [
          ...months(ctx.today).filter((m) => m < String(next)).map((m) => ({ value: m, label: formatShortMonth(m) })),
          { value: ctx.nextResult.slice(0, 7), label: t.chips.nextYear(next) },
        ]);
      }
      return view(masters ? t.questions.degreeMonth : t.questions.resultMonth, [
        ...(masters ? [{ value: "finished", label: t.chips.degreeFinished }] : []),
        ...months(ctx.today).map((m) => ({ value: m, label: formatShortMonth(m) })),
      ]);
    case "cgpa":
      return view(t.questions.cgpa, [{ value: "dont_know", label: t.chips.dontKnow }]);
    case "marks":
      return view(marksText(facts, t), [{ value: "dont_know", label: t.chips.dontKnow }]);
    case "countries":
      return view(
        t.questions.countries,
        [...POPULAR_COUNTRIES.map((c) => ({ value: c, label: countryName(c) })), { value: "anywhere", label: t.chips.anywhere }],
        { multi: true, max: MAX_COUNTRIES },
      );
    case "fields":
      return view(t.questions.fields, [...FIELD_KEYS.map((f) => ({ value: f, label: t.fields[f] })), { value: "not_sure", label: t.chips.notSure }], {
        multi: true,
      });
    case "budget":
      return view(t.questions.budget, BUDGET_BAND_IDS.map((b) => ({ value: b, label: t.budget[b] })));
    case "english": {
      const scores = [6, 6.5, 7, 7.5].map((s) => ({ value: `ielts:${s}`, label: t.chips.ielts(s) }));
      if (ctx.taken === q) return view(t.questions.englishScore, [...scores, { value: "not_yet", label: t.chips.noScore }]);
      return view(t.questions.english, [{ value: "not_yet", label: t.chips.notYet }, ...scores, { value: "yes", label: t.chips.otherScore }]);
    }
    case "sat":
      if (ctx.taken === q) return view(t.questions.satScore, [{ value: "not_yet", label: t.chips.noScore }]);
      return view(t.questions.sat, [
        { value: "yes", label: t.chips.yes },
        { value: "not_yet", label: t.chips.notYet },
      ]);
    case "summary":
      return view(t.questions.summary, [
        { value: "looks_right", label: t.chips.looksRight },
        ...summaryItems(facts, ctx, ctx.messages).map((item) => ({ value: `fix:${item.fact}`, label: `${item.label}: ${item.value}` })),
      ]);
  }
}

export function reasonText(r: Refusal, m: Messages): string {
  const t = m.chat;
  switch (r.reason) {
    case "marks_over_100":
      return t.reasons.marksOver100;
    case "marks_negative":
      return t.reasons.marksNegative;
    case "marks_over_total":
      return t.reasons.marksOverTotal;
    case "marks_need_percent":
      return t.reasons.marksNeedPercent;
    case "grades_invalid":
      return t.reasons.gradesInvalid;
    case "cgpa_range":
      return t.reasons.cgpa;
    case "birth_year":
      return t.reasons.birthYear;
    case "result_month":
      return t.reasons.resultMonth;
    case "countries_max":
      return t.reasons.countriesMax;
    case "score_range":
      return t.reasons.score[r.test ?? "ielts"];
  }
}

/** A refused value is asked again with its reason: "Marks are out of 100. Did you mean 74%?" */
export function reAskView(refusal: Refusal, facts: Facts, ctx: ViewContext): QuestionView {
  const base = questionView(QUESTION_FOR[refusal.fact], facts, ctx);
  const reason = reasonText(refusal, ctx.messages);
  const t = ctx.messages.chat;
  if (refusal.reason === "marks_over_100" && refusal.suggestion !== undefined) {
    const s = refusal.suggestion;
    return { ...base, text: `${reason} ${t.questions.suggestMarks(s)}`, chips: [{ value: `pct:${s}`, label: `${s}%` }, ...base.chips] };
  }
  if (refusal.reason === "countries_max") return { ...base, text: `${reason} ${t.questions.countriesMax}` };
  return { ...base, text: `${reason} ${base.text}` };
}

export type SummaryItem = { fact: FactId; label: string; value: string };

/** The summary card: every known fact that applies, each one a chip the student can tap to fix. */
export function summaryItems(facts: Facts, ctx: FlowContext, m: Messages): SummaryItem[] {
  const t = m.chat;
  return FACT_IDS.flatMap((fact) => {
    if (!needed(QUESTION_FOR[fact], facts, ctx)) return [];
    const value = describeFact(fact, facts, m);
    return value === null ? [] : [{ fact, label: fact === "resultMonth" && facts.stage === "bachelors" ? t.summaryLabels.degreeMonth : t.summaryLabels[fact], value }];
  });
}

export type ChipResult = {
  /** False when the chip doesn't belong to this question: it is treated like an unclear message. */
  valid: boolean;
  accepted: Partial<Facts>;
  refused: Refusal[];
  /** The chip's own words, kept in the chat history. */
  label: string;
  complete?: boolean;
  fix?: FactId;
  /** "Yes" to a test: nothing to store yet, its score is asked next. */
  taken?: TestQuestion;
};

/** A tapped chip sets its fact directly, through the same checks as a typed answer (no Gemini call). */
export function applyChip(q: QuestionId, value: string | readonly string[], facts: Facts, ctx: ViewContext): ChipResult {
  const values = typeof value === "string" ? [value] : [...value];
  const one = values[0] ?? "";
  const chips = questionView(q, facts, ctx).chips;
  const label = values.map((v) => chips.find((c) => c.value === v)?.label ?? v).join(", ");
  const ok = (accepted: Partial<Facts>, extra: Partial<ChipResult> = {}): ChipResult => ({ valid: true, accepted, refused: [], label, ...extra });
  const invalid: ChipResult = { valid: false, accepted: {}, refused: [], label };
  const fromRaw = (raw: RawFacts): ChipResult => {
    const check = checkFacts(raw, { boards: ctx.boards.map((b) => b.name), today: ctx.today, facts });
    return Object.keys(check.accepted).length === 0 && check.refused.length === 0 ? invalid : { valid: true, ...check, label };
  };

  switch (q) {
    case "intro":
      return one === "step_by_step" ? ok({}) : invalid;
    case "plan":
      return one === "change" ? ok({}) : invalid;
    case "birthYear":
      return one === "prefer_not" ? ok({ birthYear: null }) : /^\d{4}$/.test(one) ? fromRaw({ birth_year: Number(one) }) : invalid;
    case "citizenship":
      return one === "yes" ? ok({ isPakistani: true }) : one === "no" ? ok({ isPakistani: false }) : invalid;
    case "board":
      if (one === AT_UNIVERSITY) return ok({ stage: "bachelors" });
      return one === OTHER_BOARD || ctx.boards.some((b) => b.name === one) ? ok({ board: one }) : invalid;
    case "group":
      return isGroup(one) ? ok({ group: one }) : invalid;
    case "stage":
      return isStage(one) ? ok({ stage: one }) : invalid;
    case "resultMonth":
      if (one === "finished") return facts.stage === "bachelors" ? ok({ resultMonth: null }) : invalid;
      return fromRaw({ result_month: one });
    case "cgpa":
      return one === "dont_know" ? ok({ cgpa: null }) : invalid;
    case "marks":
      if (one === "dont_know") return ok({ marks: { basis: requiredBasis(facts), pct: null, grades: null, unknown: true } });
      return /^pct:\d+(\.\d+)?$/.test(one) ? fromRaw({ marks_percent: Number(one.slice(4)) }) : invalid;
    case "countries":
      return values.includes("anywhere") ? ok({ countries: [] }) : fromRaw({ countries: values });
    case "fields":
      return values.includes("not_sure") ? ok({ fields: [] }) : fromRaw({ fields: values });
    case "budget":
      return isBudgetBand(one) ? ok({ budget: one }) : invalid;
    case "english":
      if (one === "not_yet") return ok({ english: null });
      if (one === "yes" && ctx.taken !== q) return ok({}, { taken: q });
      return /^ielts:\d(\.5)?$/.test(one) ? fromRaw({ ielts: Number(one.slice(6)) }) : invalid;
    case "sat":
      if (one === "yes" && ctx.taken !== q) return ok({}, { taken: q });
      return one === "not_yet" ? ok({ sat: null }) : invalid;
    case "summary": {
      if (one === "looks_right") return ok({}, { complete: true });
      const fact = one.startsWith("fix:") ? (one.slice(4) as FactId) : null;
      return fact && (FACT_IDS as readonly string[]).includes(fact) ? ok({}, { fix: fact }) : invalid;
    }
  }
}
