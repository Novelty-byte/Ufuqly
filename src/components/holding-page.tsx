import type { ReactNode } from "react";

/** A plain page until the real one is built. The bottom padding keeps the chat launcher off the text. */
export function HoldingPage({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-[calc(100dvh-var(--site-header)-var(--page-end,0rem))] max-w-3xl flex-col items-start justify-center gap-4 px-6 pt-10 pb-28">
      <h1 className="text-h1">{title}</h1>
      {text && <p className="text-lead text-muted-foreground">{text}</p>}
      {children}
    </main>
  );
}
