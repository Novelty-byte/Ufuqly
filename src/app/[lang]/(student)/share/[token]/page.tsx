import { createClient } from "@supabase/supabase-js";
import type { Metadata } from "next";
import { io } from "next/cache";
import { Link } from "@/components/flight/link";
import { Suspense } from "react";
import { HoldingPage } from "@/components/holding-page";
import { OfficialLink } from "@/components/plan/plan-card";
import { formatDate } from "@/core/chat/format";
import { karachiToday } from "@/core/dates";
import { LANE_GROUPS } from "@/core/plan";
import { serverEnv } from "@/lib/env";
import { loadSharedPlan } from "@/lib/plan/data";
import { Scene } from "@/components/site/scene";
import { getMessages } from "@/messages/server";
import { shareImage } from "../../../../root";

// The same preview for every plan: WhatsApp shows it, so it says nothing about the student.
export async function generateMetadata(): Promise<Metadata> {
  const messages = await getMessages();
  const t = messages.shared;
  const title = `${t.title} | ${messages.site.name}`;
  return {
    title,
    description: t.description,
    robots: { index: false },
    referrer: "no-referrer",
    openGraph: { title, description: t.description, siteName: messages.site.name, type: "website", images: shareImage },
  };
}

export default async function SharedPlanPage({ params }: PageProps<"/[lang]/share/[token]">) {
  const messages = await getMessages();
  const t = messages.shared;
  return (
    <>
      <Scene of="share" />
      <Suspense fallback={<HoldingPage busy title={t.title} text={t.loading} />}>
        <Shared params={params} />
      </Suspense>
    </>
  );
}

const startClass = "inline-flex min-h-11 items-center rounded-xl bg-primary px-5 py-2.5 font-medium text-primary-foreground transition-[background-color,scale] duration-(--motion-fast) hover:bg-primary/85 active:scale-97";

/**
 * A parent's view of a plan. It renders on the server from `sharedPlan` alone (result date, confidence,
 * counts, lanes, names and official links), so nothing from the profile can reach this browser.
 */
async function Shared({ params }: Pick<PageProps<"/[lang]/share/[token]">, "params">) {
  const messages = await getMessages();
  const t = messages.shared;
  const { token } = await params;
  await io(); // the plan depends on today's date, so it is only read for a real request, never for a prefetch
  const env = serverEnv();
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const plan = await loadSharedPlan({ db, serverKey: env.SERVER_RECORDS_KEY }, token, karachiToday());
  if (!plan) {
    return (
      <HoldingPage title={t.missing} text={t.missingText}>
        <Link href="/start" className={startClass}>
          {t.start}
        </Link>
      </HoldingPage>
    );
  }
  const { summary } = plan;
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
      <p className="font-medium text-link">{messages.site.name}</p>
      <h1 className="mt-1 text-h2">{t.title}</h1>

      <section aria-label={t.title} className="clock-card dark mt-6 rounded-panel px-5 py-6 text-foreground sm:px-8 sm:py-8">
        <dl className="grid grid-cols-2 gap-4">
          {(
            [
              [summary.fullyFunded, t.fullyFunded, t.fullyFundedText],
              [summary.freeToApply, t.free, t.freeText],
            ] as const
          ).map(([n, label, text]) => (
            <div key={label} className="flex flex-col">
              <dt className="order-2 font-medium first-letter:uppercase">{label}</dt>
              <dd className="font-heading text-h1">{n}</dd>
              <dd className="order-3 mt-1 text-small text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 border-t pt-4 text-small text-muted-foreground">{t.of(summary.total)}</p>
        <p className="mt-1 font-medium">{t.promise}</p>
      </section>

      <p className="mt-8 text-lead">
        {t.result[plan.kind]}
        {plan.resultDate && <span className="block font-heading text-h3">{formatDate(plan.resultDate)}</span>}
        {plan.confidence && <span className="block text-small text-muted-foreground">{messages.plan.clock.confidence[plan.confidence]}</span>}
      </p>

      {([...LANE_GROUPS, "varies"] as const).map((group) =>
        plan.lanes[group].length === 0 ? null : (
          <section key={group} data-lane={group} className="rise mt-8">
            <h2 className="mb-3 text-h3">{group === "after" && plan.kind.startsWith("degree") ? t.afterDegree : t.lanes[group]}</h2>
            <ul className="divide-y rounded-card border bg-card">
              {plan.lanes[group].map((item) => (
                <li key={item.official_url + item.name} className="px-4 py-1.5">
                  <OfficialLink href={item.official_url}>{item.name}</OfficialLink>
                </li>
              ))}
            </ul>
          </section>
        ),
      )}

      <Link href="/start" className={`${startClass} mt-10`}>
        {t.start}
      </Link>
    </main>
  );
}
