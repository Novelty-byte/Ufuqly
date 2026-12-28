// POST /api/check: the scam check (UFUQLY_BUILD_NOTES.md section 1). Takes the post's text or a screenshot and
// streams each step as one line of JSON. Nothing is saved.
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { POST_MAX } from "@/core/check/limits";
import type { CheckEvent } from "@/core/check/report";
import { cleanPost } from "@/core/check/text";
import { followLink } from "@/lib/check/follow";
import { explain, readPicture, searchWeb, type Models } from "@/lib/check/gemini";
import { loadCheckRecords } from "@/lib/check/records";
import { runCheck } from "@/lib/check/run";
import { tavilySearch } from "@/lib/check/tavily";
import { serverEnv } from "@/lib/env";
import { overLimit, tooMany } from "@/lib/limit";
import { messagesFor } from "@/messages/all";
import { LANGS } from "@/messages/lang";
import { geminiClients } from "@/lib/gemini";

const PICTURE_MS = 12_000;
/** Vercel takes at most 4.5 MB a request; the page makes a screenshot smaller before it sends it. */
const PICTURE_MAX = 4_000_000;

const lang = z.enum(LANGS).default("en");
const requestSchema = z.union([
  z.object({ lang, text: z.string().trim().min(1).max(POST_MAX * 2) }),
  z.object({ lang, image: z.object({ mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string().min(1).max(PICTURE_MAX).regex(/^[A-Za-z0-9+/]+=*$/) }) }),
]);

export async function POST(request: Request) {
  const body = requestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "bad_request" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const env = serverEnv();
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  if (await overLimit(request, "check", { db, serverKey: env.SERVER_RECORDS_KEY })) return tooMany();
  const gemini = geminiClients();
  const models: Models = [
    { ai: gemini.main, model: env.GEMINI_MODEL },
    { ai: gemini.backup, model: env.GEMINI_BACKUP_MODEL },
  ];

  const encoder = new TextEncoder();
  let open = true; // false once the student has left the page
  const stream = new ReadableStream({
    cancel() {
      open = false;
    },
    async start(controller) {
      const emit = (event: CheckEvent) => {
        if (open) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        let post: string;
        if ("image" in body.data) {
          post = cleanPost(await readPicture(models, body.data.image, AbortSignal.timeout(PICTURE_MS)));
          if (!post) return emit({ type: "unreadable" });
          emit({ type: "post", text: post });
        } else {
          post = body.data.text;
        }
        await runCheck(
          post,
          {
            messages: messagesFor(body.data.lang),
            records: loadCheckRecords,
            follow: followLink,
            search: (text, record, known, signal) => searchWeb(models, (query, s) => tavilySearch(env.TAVILY_API_KEY, query, s), text, record, known, signal, body.data.lang),
            explain: (evidence, signal) => explain(models, evidence, signal, body.data.lang),
          },
          emit,
        );
      } catch (e) {
        console.error("check route:", (e as { status?: number }).status ?? (e as Error).name);
        emit({ type: "failed" });
      } finally {
        if (open) controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
