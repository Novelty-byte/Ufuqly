"use client";

import { startTransition, useOptimistic, useState } from "react";
import { saveTodo } from "@/app/[lang]/(student)/s/[id]/actions";
import { todoCount, withTick, type TodoDone, type TodoStep } from "@/core/todo";
import { useMessages } from "@/messages/client/context";

/** A scholarship's to-do list. Each tick is saved at once, with the plan. */
export function TodoList({ steps, saved }: { steps: TodoStep[]; saved: TodoDone }) {
  const t = useMessages().todo;
  // The plan's ticks, with a new one ahead of the server. One that can't be saved goes back by itself.
  const [ticks, setTick] = useOptimistic(saved, (now, { key, on }: { key: string; on: boolean }) => withTick(now, key, on));
  const [failed, setFailed] = useState(false);
  const { done, total } = todoCount(steps, ticks);

  function tick(key: string, on: boolean) {
    setFailed(false);
    startTransition(async () => {
      setTick({ key, on });
      const done = await saveTodo(key, on).catch(() => false);
      if (!done) startTransition(() => setFailed(true));
    });
  }

  return (
    <div className="rounded-card border bg-card px-4 pt-4 pb-2 sm:px-5">
      <p role="status" className="font-medium">
        {t.count(done, total)}
      </p>
      <div aria-hidden className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-secondary">
        <div className="h-full origin-left rounded-full bg-horizon transition-transform duration-(--motion-base)" style={{ transform: `scaleX(${done / total})` }} />
      </div>
      <ul className="mt-2 divide-y">
        {steps.map(({ key, title, note }) => (
          <li key={key}>
            <label className="group/step flex min-h-11 cursor-pointer items-start gap-3 py-3">
              <input type="checkbox" checked={ticks[key] ?? false} onChange={(e) => tick(key, e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
              <span className="min-w-0">
                <span className="font-medium group-has-checked/step:text-muted-foreground group-has-checked/step:line-through">{title}</span>
                {note && <span className="block text-small text-muted-foreground">{note}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p role="alert" className="text-small font-medium text-destructive">
        {failed && t.failed}
      </p>
      <p className="border-t py-3 text-small text-muted-foreground">{t.end}</p>
    </div>
  );
}
