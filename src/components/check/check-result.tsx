"use client";

import { Check, CircleAlert, CircleCheck, CircleDashed, CircleHelp, Copy, LoaderCircle, OctagonAlert, SearchCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { OfficialLink } from "@/components/plan/plan-card";
import { STEPS } from "@/core/check/limits";
import type { Report, Step, StepId } from "@/core/check/report";
import type { Verdict } from "@/core/check/verdict";
import { useMessages } from "@/messages/client/context";
import type { Progress } from "./check-form";


const LOOK: Record<Verdict, { icon: LucideIcon; colour: string }> = {
  scam: { icon: OctagonAlert, colour: "text-destructive" },
  careful: { icon: TriangleAlert, colour: "text-warning" },
  verified: { icon: CircleCheck, colour: "text-success" },
  no_signs: { icon: SearchCheck, colour: "text-link" },
  unconfirmed: { icon: CircleHelp, colour: "text-foreground" },
};

export function CheckResult({ progress }: { progress: Progress }) {
  const messages = useMessages();
  const t = messages.check;
  const { reading, read, steps, report, explanation } = progress;
  return (
    <div className="mt-8">
      <VerdictCard report={report} explanation={explanation} reading={reading} done={steps.length / STEPS.length} />
      {read && (
        <details className="mt-4 rounded-card border bg-card px-4 text-small">
          <summary className="min-h-11 cursor-pointer content-center font-medium">{t.readText}</summary>
          <p dir="auto" className="pb-4 wrap-break-word whitespace-pre-wrap text-muted-foreground">
            {read}
          </p>
        </details>
      )}
      <h2 className="mt-7 text-h3">{t.stepsTitle}</h2>
      <ul className="mt-3 space-y-4">
        {STEPS.map((id) => (
          <StepRow key={id} id={id} step={steps.find((s) => s.id === id)} />
        ))}
      </ul>
    </div>
  );
}

function VerdictCard({ report, explanation, reading, done }: { report: Report | null; explanation: string | null; reading: boolean; /** The share of the checks that have answered. */ done: number }) {
  const messages = useMessages();
  const t = messages.check;
  if (!report) {
    return (
      <div role="status" className="relative flex items-center gap-3 overflow-clip rounded-card border bg-card p-5">
        <LoaderCircle aria-hidden className="size-6 shrink-0 animate-spin text-link" />
        <p className="text-lead">{reading ? t.reading : t.checking}</p>
        {/* the horizon fills as each check below answers */}
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 origin-left bg-horizon transition-[scale] duration-(--motion-slow) ease-out-soft" style={{ scale: `${0.04 + done * 0.96} 1` }} />
      </div>
    );
  }
  const { icon: Icon, colour } = LOOK[report.verdict];
  const { title, text } = t.verdicts[report.verdict];
  return (
    <section role="status" data-verdict={report.verdict} className="verdict rounded-card border bg-card p-5">
      <div className={cn("flex items-center gap-2.5", colour)}>
        <Icon aria-hidden className="size-7 shrink-0" />
        <h2 className="text-h3">{title}</h2>
      </div>
      <p className="mt-1.5 text-lead">{text}</p>
      {!report.finished && <p className="mt-2 w-fit rounded-full bg-secondary px-3 py-1 text-label">{t.unfinished}</p>}
      <p className="mt-3 min-h-[3lh] text-muted-foreground">{explanation}</p>
      {report.official && (
        <div className="mt-3 border-t pt-2">
          <OfficialLink href={report.official.url} note={report.official.name}>
            {t.officialLabel}
          </OfficialLink>
        </div>
      )}
      {report.warning && <CopyWarning text={report.warning} />}
    </section>
  );
}

/** Extra 5. The button's icon changes for a moment, and the words are shown when the browser won't copy. */
function CopyWarning({ text }: { text: string }) {
  const messages = useMessages();
  const t = messages.check;
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("failed");
    }
  }
  const swap = "swap-icon size-5";
  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-medium text-primary-foreground transition-[background-color,scale] duration-(--motion-fast) hover:bg-primary/85 active:scale-97 sm:w-auto"
      >
        <span aria-hidden className="relative size-5">
          <Copy className={cn(swap, state === "copied" && "swap-out")} />
          <Check className={cn(swap, state !== "copied" && "swap-out")} />
        </span>
        <span aria-live="polite">{state === "copied" ? t.share.copied : t.share.copy}</span>
      </button>
      {state === "failed" && (
        <div className="mt-3 text-small">
          <p>{t.share.failed}</p>
          <p className="mt-2 rounded-xl bg-secondary p-3 wrap-break-word whitespace-pre-wrap select-all">{text}</p>
        </div>
      )}
    </div>
  );
}

const STEP_LOOK: Record<Step["state"], { icon: LucideIcon; colour: string }> = {
  done: { icon: CircleCheck, colour: "text-success" },
  bad: { icon: CircleAlert, colour: "text-destructive" },
  failed: { icon: CircleDashed, colour: "text-muted-foreground" },
};

function StepRow({ id, step }: { id: StepId; step: Step | undefined }) {
  const messages = useMessages();
  const t = messages.check;
  const { icon: Icon, colour } = step ? STEP_LOOK[step.state] : { icon: LoaderCircle, colour: "animate-spin text-link" };
  return (
    <li data-step={id} data-state={step?.state ?? "waiting"} className="flex gap-3">
      <Icon aria-hidden className={cn("mt-0.5 size-5 shrink-0", colour)} />
      <div className="min-w-0 text-small">
        <h3 className="font-sans text-body leading-snug font-medium">
          {t.steps[id]}
          <span className="sr-only">{`: ${t.stepStates[step?.state ?? "waiting"]}`}</span>
        </h3>
        {step?.lines.map((line) => (
          <p key={line.text} className="mt-0.5 wrap-break-word text-muted-foreground">
            {line.url ? (
              <a href={line.url} target="_blank" rel="noopener noreferrer" className="inline-block min-h-11 content-center text-link underline decoration-link/40 hover:decoration-link">
                {line.text}
              </a>
            ) : (
              line.text
            )}
          </p>
        ))}
      </div>
    </li>
  );
}
