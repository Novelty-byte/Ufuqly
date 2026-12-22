// The chat's first question, on its own so the chat window can show it without loading the whole flow.
import { messages } from "@/messages/en";
import type { QuestionView } from "./flow";

const t = messages.chat;

export const INTRO_QUESTION: QuestionView = {
  id: "intro",
  text: t.questions.intro,
  chips: [{ value: "step_by_step", label: t.chips.stepByStep }],
  multi: false,
};
