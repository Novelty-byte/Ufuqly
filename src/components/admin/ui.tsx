import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { messages } from "@/messages/en";

const t = messages.admin;

export const buttonClass =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-center font-medium transition-[background-color,scale] duration-(--motion-fast) active:scale-97 disabled:cursor-default disabled:opacity-60";
export const primary = "bg-primary text-primary-foreground hover:bg-primary/85";
export const quiet = "bg-secondary hover:bg-foreground/12";
export const danger = "bg-destructive text-white hover:bg-destructive/85";
export const linkClass = "inline-flex min-h-11 items-center gap-1.5 font-medium text-link underline decoration-link/40 hover:decoration-link";
export const inputClass = "min-h-11 w-full rounded-xl border bg-card px-3.5 py-2.5 aria-invalid:border-destructive";
export const cardClass = "rounded-card border bg-card p-4 sm:p-5";
const chipClass = "inline-flex min-h-11 items-center justify-center rounded-full border px-4 py-2 text-small font-medium transition-[background-color,border-color,scale] duration-(--motion-fast) active:scale-97";

export function ChipLink({ href, on, children }: { href: string; on: boolean; children: ReactNode }) {
  return (
    <Link href={href} aria-current={on ? "true" : undefined} className={`${chipClass} ${on ? "border-transparent bg-primary text-primary-foreground" : "bg-card hover:border-link"}`}>
      {children}
    </Link>
  );
}

export function Tag({ tone = "plain", children }: { tone?: "plain" | "warning"; children: ReactNode }) {
  return <span className={`rounded-full px-2.5 py-1 text-label ${tone === "warning" ? "bg-warning/12 text-warning" : "bg-secondary"}`}>{children}</span>;
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={linkClass}>
      <ArrowLeft aria-hidden className="size-4" />
      {children}
    </Link>
  );
}

/** What the last action did, from the address it sent the admin to. */
export function Done({ done }: { done: string | undefined }) {
  const text = done && done in t.done ? t.done[done as keyof typeof t.done] : null;
  return text && (
    <p role="status" className="mt-4 rounded-xl bg-success/10 px-4 py-3 font-medium text-success">
      {text}
    </p>
  );
}

export const Loading = () => <p className="py-10 text-muted-foreground">{t.loading}</p>;

/** One value of a search param, whatever the address holds. */
export const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);
