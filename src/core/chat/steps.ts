// The chat's six modules, on their own so the chat window can show how far along the student is without
// loading the whole flow.
export const MODULES = [
  { id: "about_you", questions: ["intro", "birthYear", "citizenship"] },
  { id: "school", questions: ["board", "group", "stage", "resultMonth"] },
  { id: "marks", questions: ["marks", "cgpa"] },
  { id: "goals", questions: ["countries", "fields"] },
  { id: "money_tests", questions: ["budget", "english", "sat"] },
  { id: "summary", questions: ["summary"] },
] as const;

/** 1 to 6; 0 before the first answer and beside a finished plan, when there is nothing to count. */
export const stepOf = (question: string): number => (question === "intro" ? 0 : MODULES.findIndex((m) => (m.questions as readonly string[]).includes(question)) + 1);
