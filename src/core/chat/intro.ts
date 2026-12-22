// The chat's first question and the one shown beside a finished plan, on their own so the chat window can
// show them without loading the whole flow.
import { messages } from "@/messages/en";
import type { QuestionView } from "./flow";

const t = messages.chat;

export const INTRO_QUESTION: QuestionView = {
  id: "intro",
  text: t.questions.intro,
  chips: [{ value: "step_by_step", label: t.chips.stepByStep }],
  multi: false,
};

/** Asks nothing: the student can ask about the plan, or open the summary card to change a detail. */
export const PLAN_QUESTION: QuestionView = {
  id: "plan",
  text: "",
  chips: [{ value: "change", label: t.chips.change }],
  multi: false,
};
