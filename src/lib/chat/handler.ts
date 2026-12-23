// The body of POST /api/chat/turn, kept apart from the route so it can be tested with fake calls.
import type { BoardOption } from "@/core/chat/flow";
import { parseChatRequest } from "@/core/chat/request";
import { runTurn, type TurnDeps, type TurnResponse } from "@/core/chat/turn";
import type { IsoDate } from "@/core/types";
import type { Messages } from "@/messages/en";

/** `timing` is a Server-Timing header: how long each Gemini call took and how it ended. */
export type TurnReply = { status: 200; body: Omit<TurnResponse, "trace"> & { trace?: TurnResponse["trace"] }; timing: string } | { status: 400; body: { error: "bad_request" } };

export async function handleTurn(
  body: unknown,
  deps: TurnDeps,
  opts: { boards: readonly BoardOption[]; today: IsoDate; messages: Messages; withTrace: boolean },
): Promise<TurnReply> {
  const request = parseChatRequest(
    body,
    opts.boards.map((b) => b.name),
  );
  if (!request) return { status: 400, body: { error: "bad_request" } };
  const { trace, ...result } = await runTurn(request.state, request.input, deps, { boards: opts.boards, today: opts.today, messages: opts.messages });
  const timing = (["call1", "call2"] as const).map((call) => `${call};dur=${trace.ms[call]};desc=${trace[call]}`).join(", ");
  return { status: 200, body: opts.withTrace ? { ...result, trace } : result, timing };
}
