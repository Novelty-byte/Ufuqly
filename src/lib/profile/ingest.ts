// The body of POST /api/ingest-profile, kept apart from the route so it can be tested with a fake save.
import { z } from "zod";
import { flowClock, type BoardOption } from "@/core/chat/flow";
import { toProfile, type ProfileColumns } from "@/core/chat/profile";
import { sanitizeFacts } from "@/core/chat/request";
import { clockForFacts, type TurnDeps } from "@/core/chat/turn";
import type { IsoDate } from "@/core/types";
import { LANGS, type Lang } from "@/messages/lang";

const requestSchema = z.object({ facts: z.record(z.string(), z.unknown()), lang: z.enum(LANGS).default("en") });

export type IngestDeps = {
  /** The signed-in student, or null. */
  userId: string | null;
  getHistory: TurnDeps["getHistory"];
  save(profile: ProfileColumns & { id: string; lang: Lang }): Promise<void>;
};

export type IngestReply =
  | { status: 200; body: { id: string } }
  | { status: 400 | 401 | 409; body: { error: "bad_request" | "not_signed_in" | "incomplete" } };

/** Checks the browser's facts again, then saves them as the student's own profile. */
export async function ingestProfile(body: unknown, deps: IngestDeps, opts: { boards: readonly BoardOption[]; today: IsoDate }): Promise<IngestReply> {
  const request = requestSchema.safeParse(body);
  if (!request.success) return { status: 400, body: { error: "bad_request" } };
  if (!deps.userId) return { status: 401, body: { error: "not_signed_in" } };
  const facts = sanitizeFacts(
    request.data.facts,
    opts.boards.map((b) => b.name),
  );
  const clock = await clockForFacts(facts, deps.getHistory, opts.today);
  const profile = toProfile(facts, flowClock(clock).clockKind);
  // A fact that didn't pass the checks is missing now, so the chat has to ask it again.
  if (!profile) return { status: 409, body: { error: "incomplete" } };
  await deps.save({ id: deps.userId, lang: request.data.lang, ...profile });
  return { status: 200, body: { id: deps.userId } };
}
