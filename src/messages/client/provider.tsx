"use client";

// next/dynamic keeps each language in its own chunk, so a browser downloads only the one it shows. It has to
// be done in a client file: a server component's imports are all sent (docs: guides/lazy-loading).
import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import type { Lang } from "../lang";

const BY_LANG = {
  en: dynamic(() => import("./en").then((m) => m.EnglishMessages)),
  ur: dynamic(() => import("./ur").then((m) => m.RomanUrduMessages)),
};

export function Messages({ lang, children }: { lang: Lang; children: ReactNode }) {
  const Provider = BY_LANG[lang];
  return <Provider>{children}</Provider>;
}
