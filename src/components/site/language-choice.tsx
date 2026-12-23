"use client";

import { Check } from "lucide-react";
import { cn } from "cn";
import { useLang } from "@/messages/client/context";
import { LANG_NAMES, LANGS } from "@/messages/lang";
import { rememberLanguage, switchLanguage } from "./language";

/** English or Roman Urdu, the current one ticked. */
export function LanguageChoice({ className, reopenChat }: { className?: string; reopenChat?: boolean }) {
  const current = useLang();
  return (
    <div role="group" aria-label="Language / Zabaan" className={cn("flex flex-wrap gap-2", className)}>
      {LANGS.map((lang) => (
        <button
          key={lang}
          type="button"
          aria-pressed={lang === current}
          onClick={() => (lang === current ? rememberLanguage(lang) : void switchLanguage(lang, reopenChat))}
          className="chip inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-input bg-secondary px-4 py-2 text-small font-medium transition-[background-color,border-color,scale] duration-(--motion-fast) hover:border-horizon hover:bg-accent active:scale-97 aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        >
          {lang === current && <Check aria-hidden className="size-4" />}
          {LANG_NAMES[lang]}
        </button>
      ))}
    </div>
  );
}
