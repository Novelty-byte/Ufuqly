"use client";

import { LoaderCircle, MonitorSmartphone } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";
import { cn } from "cn";
import { Link } from "@/components/flight/link";
import { choosePlan, signOut, toGoogle } from "@/lib/google/actions";
import { useMessages } from "@/messages/client/context";

const quiet =
  "inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-secondary px-5 py-2.5 text-center font-medium transition-[background-color,scale] duration-(--motion-fast) hover:bg-foreground/12 active:scale-97 disabled:cursor-default sm:w-auto";
const Spinner = () => <LoaderCircle aria-hidden className="size-5 animate-spin" />;

function Failed({ show }: { show: boolean }) {
  const t = useMessages().google;
  return (
    <p role="alert" className="mt-2 text-small text-destructive empty:hidden">
      {show ? t.failed : ""}
    </p>
  );
}

/** What Google's visit came to, from the address it came back to. */
function Outcome() {
  const t = useMessages().google;
  const outcome = useSearchParams().get("google");
  if (outcome === "none") return <p role="status" className="mt-2 text-small">{t.none}</p>;
  return <Failed show={outcome === "failed"} />;
}

/** One button for both ways: what is on this device moves into the Google account, and what is there opens. */
export function GoogleButton({ from, asLink, className }: { /** Where to come back to when they change their mind. */ from: "plan" | "start"; /** Beside something more important. */ asLink?: boolean; className?: string }) {
  const t = useMessages().google;
  const [error, action, pending] = useActionState(toGoogle, null);
  return (
    <form action={action} className={className}>
      <input type="hidden" name="from" value={from} />
      <button disabled={pending} className={asLink ? "inline-flex min-h-11 cursor-pointer items-center gap-2 text-small font-medium text-link underline decoration-link/40 hover:decoration-link disabled:cursor-default" : quiet}>
        {pending ? <Spinner /> : <MonitorSmartphone aria-hidden className="size-5" />}
        {pending ? t.going : from === "plan" ? t.save : t.open}
      </button>
      {error ? (
        <Failed show />
      ) : (
        <Suspense>
          <Outcome />
        </Suspense>
      )}
    </form>
  );
}

/** On the plan page: the button, or the account the plan is saved to. */
export function GooglePanel({ email }: { /** Partly hidden; null when the plan is on this device only. */ email: string | null }) {
  const messages = useMessages();
  if (!email) return <GoogleButton from="plan" />;
  return (
    <p className="flex flex-wrap items-center gap-x-2 rounded-xl bg-secondary px-4 text-small sm:order-last sm:basis-full">
      <MonitorSmartphone aria-hidden className="size-5 text-link" />
      <span className="min-w-0 break-words">{messages.google.savedTo(email)}</span>
      <Link href="/settings" className="inline-flex min-h-11 items-center font-medium text-link underline decoration-link/40 hover:decoration-link">
        {messages.settings.title}
      </Link>
    </p>
  );
}

export function KeepForm({ keep, label }: { keep: "google" | "here"; label: string }) {
  const t = useMessages().google.choose;
  const [error, action, pending] = useActionState(choosePlan, null);
  return (
    <form action={action} className="mt-5">
      <input type="hidden" name="keep" value={keep} />
      <button disabled={pending} aria-label={`${t.keep}: ${label}`} className={cn(quiet, "bg-primary text-primary-foreground hover:bg-primary/85 sm:w-full")}>
        {pending && <Spinner />}
        {pending ? t.keeping : t.keep}
      </button>
      <Failed show={error !== null} />
    </form>
  );
}

export function SignOutForm() {
  const t = useMessages().google;
  const [error, action, pending] = useActionState(signOut, null);
  return (
    <form action={action}>
      <button disabled={pending} className={quiet}>
        {pending && <Spinner />}
        {pending ? t.signingOut : t.signOut}
      </button>
      <Failed show={error !== null} />
    </form>
  );
}
