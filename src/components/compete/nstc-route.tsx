import { OfficialLink } from "@/components/plan/plan-card";
import { formatDate } from "@/core/chat/format";
import { dateText, whoText, type NstcRoute } from "@/core/compete";
import type { IsoDate } from "@/core/types";
import { getMessages } from "@/messages/server";


/** One test, one team, four olympiads: the steps stand on the horizon line. */
export async function NstcRouteCard({ route, today }: { route: NstcRoute; today: IsoDate }) {
  const messages = await getMessages();
  const t = messages.compete.nstc;
  const { test, olympiads } = route;
  const when = test.deadline >= today ? t.open(formatDate(test.deadline)) : t.last(formatDate(test.deadline), dateText(test.contestDates));
  return (
    <section aria-labelledby="nstc" className="dark clock-card mt-6 rounded-panel bg-linear-to-b from-sky to-sea p-5 text-foreground sm:p-7">
      <h2 id="nstc" className="text-h3">
        {t.title}
      </h2>
      <p className="mt-1 text-muted-foreground">{t.text}</p>
      <ol className="mt-5 grid gap-x-6 sm:grid-cols-[1fr_1fr_1.6fr]">
        <Step title={t.test}>
          <p>{whoText(test, messages)}</p>
          {test.entryFee && <p>{`${messages.compete.card.fee}: ${test.entryFee}`}</p>}
        </Step>
        <Step title={t.team} />
        <Step title={t.final} last>
          <ul className="mt-1 grid grid-cols-2 gap-x-4 gap-y-2">
            {olympiads.map((o) => (
              <li key={o.short}>
                <span className="block font-medium text-foreground">{`${o.subject}: ${o.short}`}</span>
                <span className="block text-balance">{t.olympiads[o.short]}</span>
              </li>
            ))}
          </ul>
        </Step>
      </ol>
      <p className="mt-5 text-small">{when}</p>
      <OfficialLink href={test.officialUrl}>{t.official}</OfficialLink>
    </section>
  );
}

function Step({ title, last, children }: { title: string; last?: boolean; children?: React.ReactNode }) {
  return (
    <li className={`relative pl-6 text-small text-muted-foreground sm:pt-6 sm:pb-0 sm:pl-0 ${last ? "" : "pb-5"}`}>
      {/* the line runs down on a phone and across from sm; each step is a sun on it */}
      {!last && <span aria-hidden className="absolute top-3 bottom-0 left-[0.28rem] w-px bg-horizon/50 sm:top-[0.28rem] sm:-right-6 sm:bottom-auto sm:left-0 sm:h-px sm:w-auto" />}
      <span aria-hidden className="absolute top-1.5 left-0 size-2.5 rounded-full bg-horizon shadow-[0_0_12px_2px_rgb(127_211_240/45%)] sm:top-0" />
      <h3 className="font-sans text-body font-medium text-foreground">{title}</h3>
      {children}
    </li>
  );
}
