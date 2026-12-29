"use client";

import { BellRing, LoaderCircle, Mail } from "lucide-react";
import { Link } from "@/components/flight/link";
import { useActionState, useState } from "react";
import { cn } from "cn";
import { askForReminders } from "@/app/[lang]/(student)/settings/actions";
import { useMessages } from "@/messages/client/context";


/** Email reminders on the plan page: a button that opens the form, or the address they go to. */
export function RemindersPanel({ email, className }: { /** Partly hidden; null when reminders are off. */ email: string | null; /** The plan's action buttons. */ className: string }) {
  const messages = useMessages();
  const t = messages.reminders;
  const [open, setOpen] = useState(false);
  const [answer, action, pending] = useActionState(askForReminders, null);
  const error = typeof answer === "string" ? answer : null;
  const sentTo = typeof answer === "object" ? answer?.sentTo : undefined;

  if (email) {
    return (
      <p role="status" className="flex flex-wrap items-center gap-x-2 rounded-xl bg-secondary px-4 text-small sm:order-last sm:basis-full">
        <BellRing aria-hidden className="size-5 text-link" />
        <span className="min-w-0 break-words">{t.on(email)}</span>
        <Link href="/settings" className="inline-flex min-h-11 items-center font-medium text-link underline decoration-link/40 hover:decoration-link">
          {messages.settings.title}
        </Link>
      </p>
    );
  }
  return (
    <>
      <button type="button" aria-expanded={open} aria-controls="reminders-form" onClick={() => setOpen(!open)} className={cn(className, "bg-secondary hover:bg-foreground/12")}>
        <Mail aria-hidden className="size-5" />
        {t.button}
      </button>
      <form id="reminders-form" hidden={!open} action={action} noValidate className="rounded-card border bg-card p-4 sm:order-last sm:basis-full sm:p-5">
        <p className="text-small text-muted-foreground">{t.text}</p>
        <label htmlFor="reminders-email" className="mt-3 block font-medium">
          {t.label}
        </label>
        <div className="mt-1.5 grid gap-2 sm:flex">
          <input
            id="reminders-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={sentTo}
            maxLength={254}
            aria-invalid={error === "invalid"}
            aria-describedby="reminders-error"
            className="min-h-11 w-full min-w-0 rounded-xl border border-muted-foreground bg-background px-3.5 sm:max-w-sm"
          />
          <button disabled={pending} className={cn(className, "bg-primary text-primary-foreground hover:bg-primary/85 disabled:cursor-default")}>
            {pending && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
            {pending ? t.saving : t.submit}
          </button>
        </div>
        <p id="reminders-error" role="alert" className="mt-2 text-small text-destructive empty:hidden">
          {error ? t.errors[error] : ""}
        </p>
        <p role="status" className="mt-2 text-small empty:hidden">
          {sentTo ? t.sent(sentTo) : ""}
        </p>
      </form>
    </>
  );
}
