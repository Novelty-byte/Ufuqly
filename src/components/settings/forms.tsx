"use client";

import { LoaderCircle } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { cn } from "cn";
import { confirmReminders, deleteMyData, stopReminders, turnOffReminders } from "@/app/[lang]/(student)/settings/actions";
import { chatStore } from "@/lib/chat/browser";
import { useMessages } from "@/messages/client/context";


const buttonClass =
  "inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-center font-medium transition-[background-color,scale] duration-(--motion-fast) active:scale-97 disabled:cursor-default sm:w-auto";
const quiet = "bg-secondary hover:bg-foreground/12";
const danger = "bg-destructive text-white hover:bg-destructive/85";

const Spinner = () => <LoaderCircle aria-hidden className="size-5 animate-spin" />;
function Failed({ show }: { show: boolean }) {
  const t = useMessages().settings;
  return (
    <p role="alert" className="mt-2 text-small text-destructive empty:hidden">
      {show ? t.failed : ""}
    </p>
  );
}

export function TurnOffForm() {
  const messages = useMessages();
  const t = messages.settings;
  const [error, action, pending] = useActionState(turnOffReminders, null);
  return (
    <form action={action}>
      <button disabled={pending} className={cn(buttonClass, quiet)}>
        {pending && <Spinner />}
        {pending ? t.reminders.turningOff : t.reminders.turnOff}
      </button>
      <Failed show={error !== null} />
    </form>
  );
}

export function StopForm({ token }: { token: string }) {
  const messages = useMessages();
  const t = messages.settings;
  const [error, action, pending] = useActionState(stopReminders, null);
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      <button disabled={pending} className={cn(buttonClass, "bg-primary text-primary-foreground hover:bg-primary/85")}>
        {pending && <Spinner />}
        {t.stop.button}
      </button>
      <Failed show={error !== null} />
    </form>
  );
}

export function ConfirmForm({ token }: { token: string }) {
  const messages = useMessages();
  const t = messages.settings;
  const [error, action, pending] = useActionState(confirmReminders, null);
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      <button disabled={pending} className={cn(buttonClass, "bg-primary text-primary-foreground hover:bg-primary/85")}>
        {pending && <Spinner />}
        {messages.reminders.submit}
      </button>
      <p role="alert" className="mt-2 text-small text-destructive empty:hidden">
        {error === "invalid" ? t.confirm.invalidText : error ? t.failed : ""}
      </p>
    </form>
  );
}

/** Two taps: the first only asks. */
export function DeleteForm() {
  const messages = useMessages();
  const t = messages.settings;
  const [asking, setAsking] = useState(false);
  const [error, action, pending] = useActionState(deleteMyData, null);
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={cn(buttonClass, "border border-destructive text-destructive hover:bg-destructive/8")}>
        {t.data.button}
      </button>
    );
  }
  return (
    <form action={action}>
      <div className="grid gap-2 sm:flex">
        <button disabled={pending} className={cn(buttonClass, danger)}>
          {pending && <Spinner />}
          {pending ? t.data.deleting : t.data.confirm}
        </button>
        <button type="button" autoFocus disabled={pending} onClick={() => setAsking(false)} className={cn(buttonClass, quiet)}>
          {t.data.cancel}
        </button>
      </div>
      <Failed show={error !== null} />
    </form>
  );
}

/** The chat keeps its answers in this tab, so they go with the rest. */
export function ForgetChat() {
  useEffect(() => chatStore.forget(), []);
  return null;
}
