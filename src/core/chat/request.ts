// What /api/chat/turn accepts. The chat state lives in the browser, so the server checks it again on every
// turn: a fact that isn't valid is dropped (and asked again), never trusted.
import { z } from "zod";
import { ENGLISH_TESTS } from "../requirements";
import { STUDENT_GROUPS } from "../types";
import { isCountryCode } from "./countries";
import {
  BUDGET_BAND_IDS,
  CHAT_STAGES,
  FACT_IDS,
  FIELD_KEYS,
  FIRST_BIRTH_YEAR,
  MAX_COUNTRIES,
  MAX_GRADES,
  CGPA_MAX,
  OTHER_BOARD,
  normalizeGrade,
  validScore,
  type Facts,
} from "./facts";
import { QUESTION_IDS } from "./flow";
import { MESSAGE_MAX } from "./limits";
import { HISTORY_TURNS, TURN_TEXT_MAX, newChatState, type ChatState, type TurnInput } from "./turn";

const enumOf = <T extends string>(values: readonly T[]) => z.enum(values as unknown as [T, ...T[]]);

function factSchemas(boards: readonly string[]) {
  return {
    birthYear: z.number().int().min(FIRST_BIRTH_YEAR).max(2100).nullable(),
    isPakistani: z.boolean(),
    board: z.string().refine((b) => b === OTHER_BOARD || boards.includes(b)),
    group: z.enum(STUDENT_GROUPS),
    stage: z.enum(CHAT_STAGES),
    resultMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).nullable(),
    cgpa: z.number().min(0).max(CGPA_MAX).nullable(),
    marks: z.object({
      basis: z.enum(["matric", "part1", "final", "grades"]).nullable(),
      pct: z.number().min(0).max(100).nullable(),
      grades: z
        .array(z.string().refine((g) => normalizeGrade(g) === g))
        .min(1)
        .max(MAX_GRADES)
        .nullable(),
      unknown: z.boolean(),
    }),
    countries: z.array(z.string().refine(isCountryCode)).max(MAX_COUNTRIES),
    fields: z.array(enumOf(FIELD_KEYS)),
    budget: enumOf(BUDGET_BAND_IDS),
    english: z
      .object({ test: z.enum(ENGLISH_TESTS), score: z.number() })
      .refine((e) => validScore(e.test, e.score))
      .nullable(),
    sat: z
      .number()
      .refine((s) => validScore("sat", s))
      .nullable(),
  } satisfies Record<keyof Facts, z.ZodType>;
}

/** Keeps each stored fact only if it is still a valid value. */
export function sanitizeFacts(raw: unknown, boards: readonly string[]): Facts {
  if (!raw || typeof raw !== "object") return {};
  const schemas = factSchemas(boards);
  const facts: Facts = {};
  for (const id of FACT_IDS) {
    const value = (raw as Record<string, unknown>)[id];
    if (value === undefined) continue;
    const parsed = schemas[id].safeParse(value);
    if (parsed.success) Object.assign(facts, { [id]: parsed.data });
  }
  return facts;
}

const stateSchema = z.object({
  v: z.literal(1),
  facts: z.unknown(),
  turns: z.number().int().min(0).max(10_000),
  sideRun: z.number().int().min(0).max(1_000),
  focus: enumOf(FACT_IDS).nullable(),
  planned: z.boolean().optional(),
  taken: z.enum(["english", "sat"]).optional(),
  history: z
    .array(z.object({ role: z.enum(["student", "ufuqly"]), text: z.string().max(TURN_TEXT_MAX * 4) }))
    .max(HISTORY_TURNS * 4),
});

const inputSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("show") }),
  z.object({ type: z.literal("text"), text: z.string().trim().min(1).max(MESSAGE_MAX) }),
  z.object({
    type: z.literal("chip"),
    question: enumOf(QUESTION_IDS),
    value: z.union([z.string().max(60), z.array(z.string().max(60)).min(1).max(12)]),
  }),
]);

const requestSchema = z.object({ state: z.unknown().optional(), input: inputSchema });

/** The turn request, or null when it is malformed (400). A stored state that doesn't parse starts over. */
export function parseChatRequest(body: unknown, boards: readonly string[]): { state: ChatState; input: TurnInput } | null {
  const request = requestSchema.safeParse(body);
  if (!request.success) return null;
  const stored = stateSchema.safeParse(request.data.state);
  const state: ChatState = stored.success
    ? {
        ...stored.data,
        facts: sanitizeFacts(stored.data.facts, boards),
        history: stored.data.history.slice(-HISTORY_TURNS).map((t) => ({ ...t, text: t.text.slice(0, TURN_TEXT_MAX) })),
      }
    : newChatState();
  return { state, input: request.data.input };
}
