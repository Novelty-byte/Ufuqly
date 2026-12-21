// All English UI text lives here (UFUQLY_BUILD_NOTES.md section 1). Roman Urdu is added as a second
// file in phase 9, so components never hold text of their own.
export const messages = {
  site: {
    name: "Ufuqly",
    description: "Plan funded study around the day your board result comes out.",
  },
} as const;

export type Messages = typeof messages;
