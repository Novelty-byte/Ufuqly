// The chat's first question and the one shown beside a finished plan, on their own so the chat window can
// show them without loading the whole flow.
import type { Messages } from "@/messages/en";
import type { QuestionView } from "./flow";

export const introQuestion = (m: Messages): QuestionView => ({
  id: "intro",
  text: m.chat.questions.intro,
  chips: [{ value: "step_by_step", label: m.chat.chips.stepByStep }],
  multi: false,
});

/** Asks nothing: the student can ask about the plan, or open the summary card to change a detail. */
export const planQuestion = (m: Messages): QuestionView => ({
  id: "plan",
  text: "",
  chips: [{ value: "change", label: m.chat.chips.change }],
  multi: false,
});
