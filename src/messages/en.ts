// All English UI text lives here (UFUQLY_BUILD_NOTES.md section 1). Roman Urdu is added as a second
// file in phase 9, so components never hold text of their own.
export const messages = {
  site: {
    name: "Ufuqly",
    description: "Plan funded study around the day your board result comes out.",
  },
  calendar: {
    name: "Ufuqly plan",
    result: "Your board result is expected",
    deadline: (name: string) => `Deadline: ${name}`,
    uploadBy: (name: string) => `Upload your result: ${name}`,
    competition: (name: string) => `Competition deadline: ${name}`,
    reminder: (title: string, days: number) => `${days} ${days === 1 ? "day" : "days"} left. ${title}`,
    resultNote: {
      announced: "The date your board announced.",
      estimate: "An estimate from your board's past dates, not an official date.",
      student: "The month you gave, not an official date.",
    },
  },
} as const;

export type Messages = typeof messages;
