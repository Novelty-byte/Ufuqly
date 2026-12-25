"use client";

import { Bookmark } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { cn } from "cn";
import { Link } from "@/components/flight/link";
import type { SavedKind } from "@/core/saved";
import { setSaved } from "@/lib/saved/actions";
import { ensureSession } from "@/lib/supabase/browser";
import { useMessages } from "@/messages/client/context";

const lineClass = "inline-flex min-h-11 cursor-pointer items-center font-medium text-link underline decoration-link/40 hover:decoration-link";

/**
 * Saves a scholarship or a competition, or takes it off again. The words change at once, and change back if it
 * couldn't be saved. The line that says what happened takes a row of its own, so the parent must be a wrapping flex row.
 */
export function SaveButton({ kind, id, name, saved, here }: { kind: SavedKind; id: string; name: string; /** As the server has it. */ saved: boolean; /** On the saved page itself: everything there is saved, so the button says "Remove", and no link leads to it. */ here?: boolean }) {
  const t = useMessages().save;
  const [on, setOn] = useOptimistic(saved);
  const [said, setSaid] = useState<"added" | "removed" | "failed" | null>(null);
  const [, start] = useTransition();

  function save(next: boolean) {
    setSaid(null);
    start(async () => {
      setOn(next);
      const send = () => setSaved(kind, id, next);
      try {
        let answer = await send();
        // a visitor gets a hidden account with the first save, never by just looking
        if (answer === "no_session") answer = await ensureSession().then(send);
        setSaid(answer !== "done" ? "failed" : next ? "added" : "removed");
      } catch {
        setSaid("failed");
      }
    });
  }

  return (
    <>
      <button
        type="button"
        aria-pressed={here ? undefined : on}
        aria-label={(!on ? t.saveName : here ? t.removeName : t.savedName)(name)}
        onClick={() => save(!on)}
        className={cn(
          "inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-small font-medium transition-[background-color,border-color,scale] duration-(--motion-fast) active:scale-97",
          on && !here ? "border-transparent bg-primary text-primary-foreground" : "bg-card hover:border-link",
        )}
      >
        <Bookmark aria-hidden className={cn("size-4 transition-[fill] duration-(--motion-fast)", on ? "fill-current" : "fill-transparent")} />
        {!on ? t.save : here ? t.remove : t.saved}
      </button>
      <p role="status" className="basis-full text-small">
        {said === "failed" && <span className="text-destructive">{t.failed}</span>}
        {said === "added" && !here && (
          <Link href="/saved" className={lineClass}>
            {t.see}
          </Link>
        )}
        {said === "removed" && (
          <span className="flex flex-wrap items-center gap-x-2">
            {t.removed}
            <button type="button" onClick={() => save(true)} className={lineClass}>
              {t.undo}
            </button>
          </span>
        )}
      </p>
    </>
  );
}
