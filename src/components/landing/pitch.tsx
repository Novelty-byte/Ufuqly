import { getMessages } from "@/messages/server";

const LANES = ["now", "after", "next"] as const;

/** The horizon opens: a line of light widens into the morning (landing-motion.tsx moves the clip-path). */
export async function Pitch() {
  const messages = await getMessages();
  const t = messages.landing.pitch;
  const { lanes } = messages.plan;
  return (
    <section aria-labelledby="pitch-title" className="pitch">
      <div className="pitch-stage">
        <div className="pitch-night dark">
          <p className="text-h1 font-heading">{t.others}</p>
        </div>
        <div className="pitch-day">
          <div className="land-wrap">
            <h2 id="pitch-title" className="text-h1">
              {t.title}
            </h2>
            <p className="mt-3 max-w-[34rem] text-lead text-muted-foreground">{t.lead}</p>
            <div className="pitch-line">
              <span aria-hidden className="pitch-today">
                {t.today}
              </span>
              <ol>
                {LANES.map((lane) => (
                  <li key={lane} data-lane={lane}>
                    <h3 className="text-h3">{lanes[lane].title}</h3>
                    <p className="mt-1.5 text-muted-foreground">{lanes[lane].text}</p>
                    {lane === "now" && (
                      <span aria-hidden className="pitch-sun">
                        <span>{t.result}</span>
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
