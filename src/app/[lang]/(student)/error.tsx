"use client";

import { HoldingPage } from "@/components/holding-page";
import { useMessages } from "@/messages/client/context";

/** A page that broke. Plain on purpose: it must also work when a download failed. Next has already logged the error. */
export default function Broken() {
  const t = useMessages().broken;
  return (
    <HoldingPage title={t.title} text={t.text}>
      {/* a full reload, not Next's retry(): a part whose download failed once isn't fetched again until then */}
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-primary px-5 py-2.5 font-medium text-primary-foreground transition-[background-color,scale] duration-(--motion-fast) hover:bg-primary/85 active:scale-97"
      >
        {t.again}
      </button>
    </HoldingPage>
  );
}
