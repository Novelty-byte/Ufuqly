import type { ReactNode } from "react";

/** A plain page: a message, or (`busy`) what shows until the real one arrives. The bottom padding keeps the chat launcher off the text. */
export function HoldingPage({ title, text, busy, children }: { title: string; text?: string; busy?: boolean; children?: ReactNode }) {
  return (
    <main aria-busy={busy} className="mx-auto flex min-h-[calc(100dvh-var(--site-header)-var(--page-end,0rem))] max-w-3xl flex-col items-start justify-center gap-4 px-6 pt-10 pb-28">
      <h1 className="text-h1">{title}</h1>
      {text && <p className="text-lead text-muted-foreground">{text}</p>}
      {children}
    </main>
  );
}
