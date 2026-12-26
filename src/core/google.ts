// "Save to my Google account" and "Open my saved plan": who this browser belongs to, and what a Google sign-in does.
import type { Claims } from "./admin/access";

export type Account = {
  id: string;
  /** Made by this browser, without a login. */
  hidden: boolean;
  /** The Google address the plan is saved to, partly hidden because students share phones. */
  google: string | null;
};

export const hideEmail = (email: string): string => email.replace(/^(.).*@/, "$1•••@");

/** The claims must come from a checked token. */
export function accountOf(claims: Claims): Account | null {
  if (!claims?.sub) return null;
  const { providers } = (claims.app_metadata ?? {}) as { providers?: unknown };
  const google = Array.isArray(providers) && providers.includes("google") && claims.email;
  return { id: claims.sub, hidden: claims.is_anonymous === true, google: google ? hideEmail(claims.email as string) : null };
}

/**
 * What to do once Google has signed the student in. `here` is the account this browser had before.
 * - `same`: it was that account already.
 * - `open`: nothing here to bring along. An account with a login keeps its own things.
 * - `join`: what was made here moves in. At most one of the two has a plan.
 * - `ask`: both have a plan, so the student picks one.
 */
export function onArrival(here: Account | null, google: Account, plan: { here: boolean; google: boolean }): "same" | "open" | "join" | "ask" {
  if (here?.id === google.id) return "same";
  if (!here?.hidden) return "open";
  return plan.here && plan.google ? "ask" : "join";
}
