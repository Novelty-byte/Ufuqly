import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import { Link } from "@/components/flight/link";
import { Suspense, type ReactNode } from "react";
import { GoogleButton, SignOutForm } from "@/components/google/google";
import { HoldingPage } from "@/components/holding-page";
import { ConfirmForm, DeleteForm, ForgetChat, StopForm, TurnOffForm } from "@/components/settings/forms";
import { karachiToday } from "@/core/dates";
import { serverEnv } from "@/lib/env";
import { loadReminderEmail } from "@/lib/plan/data";
import { readConfirmToken, readStopToken } from "@/lib/reminders/run";
import { loadSaved } from "@/lib/saved/data";
import { currentAccount, supabaseServer } from "@/lib/supabase/server";
import { Scene } from "@/components/site/scene";
import { getMessages } from "@/messages/server";


// An emailed link's token is in this page's address, so it is never sent on to another site.
export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  const t = messages.settings;
  return { title: `${t.title} | ${messages.site.name}`, robots: { index: false }, referrer: "no-referrer" };
}

const linkClass = "inline-flex min-h-11 items-center gap-1.5 font-medium text-link underline decoration-link/40 hover:decoration-link";

export default async function SettingsPage({ searchParams }: PageProps<"/[lang]/settings">) {
  const messages = await getMessages();
  const t = messages.settings;
  return (
    <>
      <Scene of="settings" />
      <Suspense fallback={<HoldingPage busy title={t.title} text={t.loading} />}>
        <Settings searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Settings({ searchParams }: Pick<PageProps<"/[lang]/settings">, "searchParams">) {
  const messages = await getMessages();
  const t = messages.settings;
  const { stop, confirm, done } = await searchParams;
  if (done === "stopped") return <HoldingPage title={t.stop.done} text={t.stop.doneText} />;
  if (done === "on") {
    return (
      <HoldingPage title={t.confirm.done} text={t.confirm.doneText}>
        <Link href="/plan" className={linkClass}>
          {messages.email.plan}
        </Link>
      </HoldingPage>
    );
  }
  if (typeof confirm === "string") {
    await io(); // whether the link is too old depends on today's date, so it is only read for a real request, never for a prefetch
    const asked = readConfirmToken(confirm, serverEnv().SERVER_RECORDS_KEY, karachiToday());
    return (
      <HoldingPage title={asked ? t.confirm.title : t.stop.invalid} text={asked ? t.confirm.text(asked.email) : t.confirm.invalidText}>
        {asked && <ConfirmForm token={confirm} />}
      </HoldingPage>
    );
  }
  if (typeof stop === "string") {
    const valid = readStopToken(stop, serverEnv().SERVER_RECORDS_KEY) !== null;
    return (
      <HoldingPage title={valid ? t.stop.title : t.stop.invalid} text={valid ? t.stop.text : t.stop.invalidText}>
        {valid && <StopForm token={stop} />}
      </HoldingPage>
    );
  }

  const db = await supabaseServer();
  const account = await currentAccount(db);
  const student = account?.id;
  const [reminders, items] = student ? await Promise.all([loadReminderEmail(db, student), loadSaved(db, student)]) : [null, []];
  if (!reminders && items.length === 0 && !account?.google) {
    const deleted = done === "deleted";
    const out = done === "out";
    return (
      <HoldingPage title={deleted ? t.data.done : out ? messages.google.out : t.nothing} text={deleted ? t.data.doneText : out ? messages.google.outText : t.nothingText}>
        {(deleted || out) && <ForgetChat />}
        {!deleted && <GoogleButton from="start" />}
        <Link href="/start" className={linkClass}>
          {messages.plan.start}
        </Link>
      </HoldingPage>
    );
  }
  return (
    <main className="mx-auto max-w-3xl px-5 pt-6 pb-16 sm:px-6 sm:pt-10">
      {reminders && (
        <Link href={`/plan/${student}`} className={linkClass}>
          <ArrowLeft aria-hidden className="size-4" />
          {t.back}
        </Link>
      )}
      <h1 className="mt-3 text-h2">{t.title}</h1>
      {/* a visitor who only saved competitions has no plan, so no reminders */}
      {reminders && (
        <Block title={messages.reminders.title}>
          <p>{reminders.email ? messages.reminders.on(reminders.email) : t.reminders.off}</p>
          {reminders.email && (
            <>
              <p className="mt-1 mb-4 text-small text-muted-foreground">{t.reminders.note}</p>
              <TurnOffForm />
            </>
          )}
        </Block>
      )}
      {account?.google && (
        <Block title={messages.google.title}>
          <p>{messages.google.text(account.google)}</p>
          <p className="mt-1 mb-4 text-small text-muted-foreground">{messages.google.signOutNote}</p>
          <SignOutForm />
        </Block>
      )}
      <Block title={t.data.title}>
        <p className="mb-4">{t.data.text}</p>
        <DeleteForm />
      </Block>
      <Link href="/privacy" className={`${linkClass} mt-6`}>
        {messages.legal.privacy.title}
      </Link>
    </main>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 rounded-card border bg-card p-5 sm:p-6">
      <h2 className="mb-2 text-h3">{title}</h2>
      {children}
    </section>
  );
}
