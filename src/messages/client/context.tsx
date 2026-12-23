"use client";

// The client components' text. Only the provider for the page's language is rendered, so the browser loads
// only that language's file.
import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Messages } from "../en";
import type { Lang } from "../lang";

type Value = { lang: Lang; messages: Messages };
const Context = createContext<Value | null>(null);

/** For the code outside React (the chat store, the fetches). Set in the browser only: a server serves both. */
let inBrowser: Value | null = null;

export function browserLanguage(): Value {
  if (!inBrowser) throw new Error("no language yet");
  return inBrowser;
}

// Set while rendering, not in an effect: the chat's own effects run before this component's would.
function remember(value: Value): void {
  if (typeof window !== "undefined") inBrowser = value;
}

export function ProvideMessages({ lang, messages, children }: Value & { children: ReactNode }) {
  remember({ lang, messages });
  const value = useMemo(() => ({ lang, messages }), [lang, messages]);
  return <Context value={value}>{children}</Context>;
}

function useValue(): Value {
  const value = useContext(Context);
  if (!value) throw new Error("no language provider");
  return value;
}

export const useMessages = () => useValue().messages;
export const useLang = () => useValue().lang;
